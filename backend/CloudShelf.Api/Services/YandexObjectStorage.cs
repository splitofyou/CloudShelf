using Amazon.S3;
using Amazon.S3.Model;
using CloudShelf.Api.Options;
using Microsoft.Extensions.Options;

namespace CloudShelf.Api.Services;

/// <summary>Stores file contents in Yandex Object Storage through its S3-compatible API.</summary>
public sealed class YandexObjectStorage(IAmazonS3 s3Client, IOptions<StorageOptions> options) : IObjectStorage
{
    private readonly string _bucketName = options.Value.BucketName;

    public async Task UploadAsync(string key, Stream content, string contentType, CancellationToken cancellationToken)
    {
        var request = new PutObjectRequest
        {
            BucketName = _bucketName,
            Key = key,
            InputStream = content,
            ContentType = contentType,
            AutoCloseStream = false
        };

        await s3Client.PutObjectAsync(request, cancellationToken);
    }

    public async Task<byte[]> DownloadAsync(string key, CancellationToken cancellationToken)
    {
        using var response = await s3Client.GetObjectAsync(_bucketName, key, cancellationToken);
        await using var output = new MemoryStream();
        await response.ResponseStream.CopyToAsync(output, cancellationToken);
        return output.ToArray();
    }

    public async Task DeleteAsync(string key, CancellationToken cancellationToken)
    {
        await s3Client.DeleteObjectAsync(_bucketName, key, cancellationToken);
    }
}
