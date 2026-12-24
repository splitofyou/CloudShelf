using System.Security.Claims;
using System.Text;
using Amazon.Runtime;
using Amazon.S3;
using CloudShelf.Api.Data;
using CloudShelf.Api.Models;
using CloudShelf.Api.Options;
using CloudShelf.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

var dataDirectory = Path.Combine(builder.Environment.ContentRootPath, "App_Data");
Directory.CreateDirectory(dataDirectory);

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? $"Data Source={Path.Combine(dataDirectory, "cloudshelf.db")}";
if (connectionString.Equals("Data Source=App_Data/cloudshelf.db", StringComparison.OrdinalIgnoreCase))
{
    connectionString = $"Data Source={Path.Combine(dataDirectory, "cloudshelf.db")}";
}
builder.Services.AddDbContext<AppDbContext>(options => options.UseSqlite(connectionString));
builder.Services.AddSingleton<IPasswordHasher<UserAccount>, PasswordHasher<UserAccount>>();
builder.Services.AddControllers();

var jwtOptions = builder.Configuration.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions();
if (Encoding.UTF8.GetByteCount(jwtOptions.Key) < 32)
{
    throw new InvalidOperationException("Jwt:Key must contain at least 32 bytes. Set Jwt__Key in environment variables.");
}

builder.Services.Configure<JwtOptions>(builder.Configuration.GetSection("Jwt"));
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtOptions.Issuer,
            ValidateAudience = true,
            ValidAudience = jwtOptions.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.Key)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30),
            NameClaimType = ClaimTypes.Email
        };
    });
builder.Services.AddAuthorization();

var storageOptions = builder.Configuration.GetSection("Storage").Get<StorageOptions>() ?? new StorageOptions();
builder.Services.Configure<StorageOptions>(builder.Configuration.GetSection("Storage"));
if (string.Equals(storageOptions.Provider, "Yandex", StringComparison.OrdinalIgnoreCase))
{
    if (string.IsNullOrWhiteSpace(storageOptions.BucketName) ||
        string.IsNullOrWhiteSpace(storageOptions.AccessKey) ||
        string.IsNullOrWhiteSpace(storageOptions.SecretKey))
    {
        throw new InvalidOperationException(
            "Yandex storage is selected, but Storage:BucketName, Storage:AccessKey or Storage:SecretKey is missing.");
    }

    builder.Services.AddSingleton<IAmazonS3>(_ =>
    {
        var config = new AmazonS3Config
        {
            ServiceURL = storageOptions.Endpoint,
            AuthenticationRegion = storageOptions.Region,
            ForcePathStyle = true
        };
        return new AmazonS3Client(
            new BasicAWSCredentials(storageOptions.AccessKey, storageOptions.SecretKey),
            config);
    });
    builder.Services.AddSingleton<IObjectStorage, YandexObjectStorage>();
}
else if (string.Equals(storageOptions.Provider, "Local", StringComparison.OrdinalIgnoreCase))
{
    var localPath = Path.IsPathRooted(storageOptions.LocalPath)
        ? storageOptions.LocalPath
        : Path.Combine(builder.Environment.ContentRootPath, storageOptions.LocalPath);
    builder.Services.AddSingleton<IObjectStorage>(_ => new LocalObjectStorage(localPath));
}
else
{
    throw new InvalidOperationException("Storage:Provider must be either 'Local' or 'Yandex'.");
}

var origins = builder.Configuration.GetSection("AllowedOrigins").Get<string[]>() ?? ["http://localhost:5173"];
builder.Services.AddCors(options => options.AddPolicy("Frontend", policy =>
    policy.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();

app.Use(async (context, next) =>
{
    try
    {
        await next();
    }
    catch (Exception exception)
    {
        app.Logger.LogError(exception, "Unhandled request error");
        if (!context.Response.HasStarted)
        {
            context.Response.Clear();
            context.Response.StatusCode = StatusCodes.Status500InternalServerError;
            await context.Response.WriteAsJsonAsync(new { error = "An unexpected server error occurred." });
        }
    }
});

await using (var scope = app.Services.CreateAsyncScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.EnsureCreatedAsync();
}

app.UseCors("Frontend");
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapGet("/health", () => Results.Ok(new { status = "ok", service = "CloudShelf API" }));

app.Run();

public partial class Program { }
