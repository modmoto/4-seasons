using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using FourSeasons.Application.Ports;
using FourSeasons.Application.UseCases;

namespace FourSeasons.Adapters.Rest;

internal static class IdeaEndpoints
{
    public static void MapIdeas(this RouteGroupBuilder ideas, Func<ClaimsPrincipal, string> owner)
    {
        ideas.MapGet("/", async (ClaimsPrincipal user, IdeaBook book, CancellationToken ct) => await book.ListAsync(owner(user), ct));

        // a bearer token, no cookie: nothing another site could send along
        ideas.MapPost("/", async (ClaimsPrincipal user, IFormFile original, IFormFile preview, [FromForm] string thumbnail,
                [FromForm] string? note, IdeaBook book, CancellationToken ct) =>
            await book.CaptureAsync(owner(user), note, thumbnail, await ReadAsync(original, ct), await ReadAsync(preview, ct), ct))
            .DisableAntiforgery();

        ideas.MapPut("/{id:guid}", async (ClaimsPrincipal user, Guid id, IdeaDraft body, IdeaBook book, CancellationToken ct) =>
            await book.DescribeAsync(owner(user), id, body, ct) is { } idea ? Results.Ok(idea) : Results.NotFound());

        ideas.MapGet("/{id:guid}/photo", async (ClaimsPrincipal user, Guid id, bool? original, IdeaBook book, HttpContext context,
            CancellationToken ct) =>
        {
            if (await book.PhotoAsync(owner(user), id, original ?? false, ct) is not { } photo) return Results.NotFound();
            context.Response.Headers.XContentTypeOptions = "nosniff";
            return Results.File(photo.Bytes, photo.ContentType);
        });

        ideas.MapDelete("/{id:guid}", async (ClaimsPrincipal user, Guid id, IdeaBook book, CancellationToken ct) =>
        {
            await book.DeleteAsync(owner(user), id, ct);
            return Results.NoContent();
        });
    }

    private static async Task<Photo> ReadAsync(IFormFile file, CancellationToken ct)
    {
        using var bytes = new MemoryStream();
        // larger files are turned down by the use case; do not read them first
        if (file.Length <= IdeaBook.MaxPhotoBytes) await file.CopyToAsync(bytes, ct);
        return new(bytes.ToArray(), file.ContentType);
    }
}
