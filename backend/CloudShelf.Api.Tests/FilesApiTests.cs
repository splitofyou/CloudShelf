using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CloudShelf.Api.DTOs;
using CloudShelf.Api.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Configuration;
using Microsoft.AspNetCore.TestHost;
using Xunit;

namespace CloudShelf.Api.Tests;

public sealed class FilesApiTests
{
    [Fact]
    public async Task User_Can_Register_Upload_List_Download_And_Delete_File()
    {
        using var factory = CreateFactory();
        using var client = factory.CreateClient();

        var email = $"user-{Guid.NewGuid():N}@example.com";
        var registerResponse = await client.PostAsJsonAsync("/api/auth/register", new
        {
            email,
            password = "StrongPassword123!"
        });

        Assert.Equal(HttpStatusCode.OK, registerResponse.StatusCode);
        var auth = await registerResponse.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(auth);
        Assert.False(string.IsNullOrWhiteSpace(auth.Token));

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);

        var payload = "CloudShelf integration test"u8.ToArray();
        using var multipart = new MultipartFormDataContent();
        using var fileContent = new ByteArrayContent(payload);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("text/plain");
        multipart.Add(fileContent, "file", "notes.txt");

        var uploadResponse = await client.PostAsync("/api/files", multipart);
        Assert.Equal(HttpStatusCode.OK, uploadResponse.StatusCode);
        var uploadedFile = await uploadResponse.Content.ReadFromJsonAsync<FileDto>();
        Assert.NotNull(uploadedFile);
        Assert.Equal("notes.txt", uploadedFile.FileName);
        Assert.Equal(payload.Length, uploadedFile.Size);

        var list = await client.GetFromJsonAsync<List<FileDto>>("/api/files");
        Assert.NotNull(list);
        Assert.Single(list);
        Assert.Equal(uploadedFile.Id, list[0].Id);

        var searchResult = await client.GetFromJsonAsync<List<FileDto>>("/api/files?search=notes");
        Assert.NotNull(searchResult);
        Assert.Single(searchResult);

        using var secondClient = factory.CreateClient();
        var secondAccountResponse = await secondClient.PostAsJsonAsync("/api/auth/register", new
        {
            email = $"other-{Guid.NewGuid():N}@example.com",
            password = "StrongPassword123!"
        });
        Assert.Equal(HttpStatusCode.OK, secondAccountResponse.StatusCode);
        var secondAuth = await secondAccountResponse.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(secondAuth);
        secondClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", secondAuth.Token);
        var secondUsersFiles = await secondClient.GetFromJsonAsync<List<FileDto>>("/api/files");
        Assert.NotNull(secondUsersFiles);
        Assert.Empty(secondUsersFiles);
        var forbiddenDownload = await secondClient.GetAsync($"/api/files/{uploadedFile.Id}/download");
        Assert.Equal(HttpStatusCode.NotFound, forbiddenDownload.StatusCode);

        var downloadResponse = await client.GetAsync($"/api/files/{uploadedFile.Id}/download");
        Assert.Equal(HttpStatusCode.OK, downloadResponse.StatusCode);
        var downloaded = await downloadResponse.Content.ReadAsByteArrayAsync();
        Assert.Equal(payload, downloaded);

        var deleteResponse = await client.DeleteAsync($"/api/files/{uploadedFile.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);

        var emptyList = await client.GetFromJsonAsync<List<FileDto>>("/api/files");
        Assert.NotNull(emptyList);
        Assert.Empty(emptyList);
    }

    [Fact]
    public async Task Files_Are_Not_Accessible_Without_Access_Token()
    {
        using var factory = CreateFactory();
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/api/files");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Registration_Rejects_Duplicate_Email()
    {
        using var factory = CreateFactory();
        using var client = factory.CreateClient();
        var email = $"duplicate-{Guid.NewGuid():N}@example.com";
        var request = new { email, password = "StrongPassword123!" };

        var first = await client.PostAsJsonAsync("/api/auth/register", request);
        var second = await client.PostAsJsonAsync("/api/auth/register", request);

        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
    }

    private static WebApplicationFactory<Program> CreateFactory()
    {
        var databasePath = Path.Combine(Path.GetTempPath(), $"cloudshelf-tests-{Guid.NewGuid():N}.db");
        return new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.ConfigureAppConfiguration((_, configuration) =>
                configuration.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["ConnectionStrings:DefaultConnection"] = $"Data Source={databasePath}",
                    ["Storage:Provider"] = "Local"
                }));
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IObjectStorage>();
                services.AddSingleton<IObjectStorage, FakeObjectStorage>();
            });
        });
    }

    private sealed class FakeObjectStorage : IObjectStorage
    {
        private readonly ConcurrentDictionary<string, byte[]> _objects = new();

        public async Task UploadAsync(string key, Stream content, string contentType, CancellationToken cancellationToken)
        {
            await using var memory = new MemoryStream();
            await content.CopyToAsync(memory, cancellationToken);
            _objects[key] = memory.ToArray();
        }

        public Task<byte[]> DownloadAsync(string key, CancellationToken cancellationToken)
        {
            cancellationToken.ThrowIfCancellationRequested();
            return _objects.TryGetValue(key, out var value)
                ? Task.FromResult(value)
                : Task.FromException<byte[]>(new FileNotFoundException("Object not found."));
        }

        public Task DeleteAsync(string key, CancellationToken cancellationToken)
        {
            cancellationToken.ThrowIfCancellationRequested();
            _objects.TryRemove(key, out _);
            return Task.CompletedTask;
        }
    }
}
