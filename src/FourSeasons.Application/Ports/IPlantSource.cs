using FourSeasons.Domain.Plants;

namespace FourSeasons.Application.Ports;

/// <summary>One entry of a shop's list of plants; <paramref name="Category"/> is the shop's own group.</summary>
public sealed record PlantListing(string Key, string Category);

/// <summary>A shop we take plants from.</summary>
public interface IPlantSource
{
    /// <summary>Grows when the way plants are read changes, so that stored plants are read again.</summary>
    int Version { get; }

    Task<IReadOnlyList<PlantListing>> ListAsync(CancellationToken ct = default);

    /// <summary>Null when the page does not describe a plant we want.</summary>
    Task<Species?> FetchAsync(PlantListing listing, CancellationToken ct = default);
}
