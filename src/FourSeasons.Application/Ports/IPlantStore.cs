using FourSeasons.Domain.Plants;

namespace FourSeasons.Application.Ports;

/// <summary>A fetched page; <paramref name="Species"/> is null when it is no plant we want.</summary>
public sealed record StoredPlant(string Id, Species? Species, DateTime FetchedAt, int Version = 0);

public interface IPlantStore
{
    Task<IReadOnlyList<StoredPlant>> AllAsync(CancellationToken ct = default);

    Task SaveAsync(StoredPlant plant, CancellationToken ct = default);
}
