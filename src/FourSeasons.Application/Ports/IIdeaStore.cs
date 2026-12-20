using FourSeasons.Domain.Ideas;

namespace FourSeasons.Application.Ports;

public sealed record Photo(byte[] Bytes, string ContentType);

/// <summary>A user's ideas. Each has the photo as taken and a smaller copy to look at.</summary>
public interface IIdeaStore
{
    Task<IReadOnlyList<Idea>> ListAsync(string owner, CancellationToken ct = default);
    Task<Idea?> GetAsync(string owner, Guid id, CancellationToken ct = default);
    Task SaveAsync(string owner, Idea idea, CancellationToken ct = default);
    Task AddAsync(string owner, Idea idea, Photo original, Photo preview, CancellationToken ct = default);
    Task<Photo?> PhotoAsync(string owner, Guid id, bool original, CancellationToken ct = default);
    Task DeleteAsync(string owner, Guid id, CancellationToken ct = default);
}
