using CloudShelf.Api.Models;

namespace CloudShelf.Api.DTOs;

public sealed record FileDto(
    Guid Id,
    string FileName,
    string ContentType,
    long Size,
    DateTime UploadedAtUtc)
{
    public static FileDto FromEntity(StoredFile file) => new(
        file.Id,
        file.OriginalFileName,
        file.ContentType,
        file.Size,
        file.UploadedAtUtc);
}
