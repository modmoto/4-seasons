using FourSeasons.Domain.Plants;

namespace FourSeasons.Application.Ports;

/// <summary>One entry of a shop's list of plants.</summary>
public sealed record PlantListing(string Key, bool Bulb);

/// <summary>A shop we take plants from.</summary>
public interface IPlantSource
{
    Task<IReadOnlyList<PlantListing>> ListAsync(CancellationToken ct = default);

    /// <summary>Null when the page does not describe a plant we want.</summary>
    Task<Species?> FetchAsync(PlantListing listing, CancellationToken ct = default);
}
