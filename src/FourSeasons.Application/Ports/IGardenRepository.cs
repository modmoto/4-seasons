using FourSeasons.Domain.Gardens;

namespace FourSeasons.Application.Ports;

public sealed record StoredGarden(string Owner, Garden Garden);

public interface IGardenRepository
{
    Task<IReadOnlyList<Garden>> ListAsync(string owner, CancellationToken ct = default);
    Task<Garden?> GetAsync(string owner, Guid id, CancellationToken ct = default);
    Task SaveAsync(string owner, Garden garden, CancellationToken ct = default);
    Task DeleteAsync(string owner, Guid id, CancellationToken ct = default);
    Task<IReadOnlyList<StoredGarden>> AllAsync(CancellationToken ct = default);
}
