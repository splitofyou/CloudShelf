using System.Security.Claims;
using CloudShelf.Api.Data;
using CloudShelf.Api.DTOs;
using CloudShelf.Api.Models;
using CloudShelf.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CloudShelf.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/files")]
public sealed class FilesController(AppDbContext db, IObjectStorage storage) : ControllerBase
{
    private const long MaxFileSize = 50L * 1024 * 1024;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<FileDto>>> GetFiles(
        [FromQuery] string? search,
        CancellationToken cancellationToken)
    {
        var userId = GetUserId();
        var query = db.Files.AsNoTracking().Where(x => x.UserId == userId);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(x => x.OriginalFileName.Contains(term));
        }

        var files = await query
            .OrderByDescending(x => x.UploadedAtUtc)
            .ToListAsync(cancellationToken);

        return Ok(files.Select(FileDto.FromEntity).ToList());
    }

    [HttpPost]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxFileSize + 1024 * 1024)]
    public async Task<ActionResult<FileDto>> Upload(
        [FromForm] IFormFile? file,
        CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
        {
            return BadRequest(new { error = "Choose a non-empty file to upload." });
        }

        if (file.Length > MaxFileSize)
        {
            return StatusCode(StatusCodes.Status413PayloadTooLarge,
                new { error = "The maximum file size is 50 MB." });
        }

        var userId = GetUserId();
        var safeFileName = Path.GetFileName(file.FileName.Replace('\\', '/'));
        if (string.IsNullOrWhiteSpace(safeFileName))
        {
            safeFileName = "uploaded-file";
        }

        if (safeFileName.Length > 255)
        {
            safeFileName = safeFileName[..255];
        }

        var objectKey = $"users/{userId:N}/{Guid.NewGuid():N}";
        var contentType = string.IsNullOrWhiteSpace(file.ContentType)
            ? "application/octet-stream"
            : file.ContentType[..Math.Min(file.ContentType.Length, 150)];

        await using (var stream = file.OpenReadStream())
        {
            await storage.UploadAsync(objectKey, stream, contentType, cancellationToken);
        }

        var entity = new StoredFile
        {
            UserId = userId,
            OriginalFileName = safeFileName,
            ObjectKey = objectKey,
            ContentType = contentType,
            Size = file.Length,
            UploadedAtUtc = DateTime.UtcNow
        };

        try
        {
            db.Files.Add(entity);
            await db.SaveChangesAsync(cancellationToken);
        }
        catch
        {
            // Avoid leaving an orphaned cloud object if metadata could not be saved.
            await storage.DeleteAsync(objectKey, cancellationToken);
            throw;
        }

        return Ok(FileDto.FromEntity(entity));
    }

    [HttpGet("{id:guid}/download")]
    public async Task<IActionResult> Download(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetUserId();
        var file = await db.Files.AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == id && x.UserId == userId, cancellationToken);

        if (file is null)
        {
            return NotFound(new { error = "File not found." });
        }

        var bytes = await storage.DownloadAsync(file.ObjectKey, cancellationToken);
        return File(bytes, file.ContentType, file.OriginalFileName);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetUserId();
        var file = await db.Files.SingleOrDefaultAsync(
            x => x.Id == id && x.UserId == userId,
            cancellationToken);

        if (file is null)
        {
            return NotFound(new { error = "File not found." });
        }

        await storage.DeleteAsync(file.ObjectKey, cancellationToken);
        db.Files.Remove(file);
        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    private Guid GetUserId()
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(value, out var userId))
        {
            throw new InvalidOperationException("The authenticated token does not contain a valid user ID.");
        }

        return userId;
    }
}
