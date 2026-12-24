namespace CloudShelf.Api.Services;

public interface IObjectStorage
{
    Task UploadAsync(string key, Stream content, string contentType, CancellationToken cancellationToken);
    Task<byte[]> DownloadAsync(string key, CancellationToken cancellationToken);
    Task DeleteAsync(string key, CancellationToken cancellationToken);
}
