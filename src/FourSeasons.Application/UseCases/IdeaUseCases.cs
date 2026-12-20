using FourSeasons.Application.Ports;
using FourSeasons.Domain.Common;
using FourSeasons.Domain.Ideas;

namespace FourSeasons.Application.UseCases;

/// <summary>What an assistant or the user says about an idea; null keeps what is there.</summary>
public sealed record IdeaDraft(string? Note = null, string? Name = null, string? SpeciesId = null, string? ObjectType = null,
    string? Color = null, int[]? BloomMonths = null);

public sealed class IdeaBook(IIdeaStore store, TimeProvider? time = null)
{
    public const int MaxPhotoBytes = 25 * 1024 * 1024;

    private static readonly string[] Images = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/gif"];

    public Task<IReadOnlyList<Idea>> ListAsync(string owner, CancellationToken ct = default) => store.ListAsync(owner, ct);

    public async Task<Idea> CaptureAsync(string owner, string? note, string thumbnail, Photo original, Photo preview,
        CancellationToken ct = default)
    {
        foreach (var photo in new[] { original, preview })
        {
            if (!Images.Contains(photo.ContentType)) throw new DomainException("Das ist kein Bild.");
            if (photo.Bytes.Length is 0 or > MaxPhotoBytes) throw new DomainException("Das Bild ist leer oder größer als 25 MB.");
        }
        if ((await store.ListAsync(owner, ct)).Count >= Idea.MaxPerUser) throw new DomainException("Die Ideenliste ist voll.");

        var idea = new Idea { CreatedAt = (time ?? TimeProvider.System).GetUtcNow().UtcDateTime, Thumbnail = thumbnail };
        idea.Describe(note: note);
        idea.Validate();
        await store.AddAsync(owner, idea, original, preview, ct);
        return idea;
    }

    public async Task<Idea?> DescribeAsync(string owner, Guid id, IdeaDraft draft, CancellationToken ct = default)
    {
        if (await store.GetAsync(owner, id, ct) is not { } idea) return null;
        idea.Describe(draft.Note, draft.Name, draft.SpeciesId, draft.ObjectType, draft.Color, draft.BloomMonths);
        await store.SaveAsync(owner, idea, ct);
        return idea;
    }

    public Task<Photo?> PhotoAsync(string owner, Guid id, bool original, CancellationToken ct = default) =>
        store.PhotoAsync(owner, id, original, ct);

    public Task DeleteAsync(string owner, Guid id, CancellationToken ct = default) => store.DeleteAsync(owner, id, ct);
}
