namespace CloudShelf.Api.Options;

public sealed class StorageOptions
{
    public string Provider { get; set; } = "Local";
    public string LocalPath { get; set; } = "App_Data/objects";
    public string BucketName { get; set; } = string.Empty;
    public string Endpoint { get; set; } = "https://s3.yandexcloud.net";
    public string Region { get; set; } = "ru-central1";
    public string AccessKey { get; set; } = string.Empty;
    public string SecretKey { get; set; } = string.Empty;
}
