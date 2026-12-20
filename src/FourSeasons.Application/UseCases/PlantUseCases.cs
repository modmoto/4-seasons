using FourSeasons.Application.Ports;
using FourSeasons.Domain.Plants;

namespace FourSeasons.Application.UseCases;

/// <summary>Makes the imported plants known to this process.</summary>
public sealed class PlantCatalog(IPlantStore store)
{
    public async Task<IReadOnlyList<Species>> LoadAsync(CancellationToken ct = default)
    {
        var plants = (await store.AllAsync(ct)).Select(p => p.Species).OfType<Species>().ToList();
        Species.Import(plants);
        return plants;
    }
}

/// <summary>
/// Runs daily in the sync process: new plants are fetched at once, known ones again after a week.
/// A plant the shop dropped stays, so that gardens keep it, but is no longer offered.
/// </summary>
public sealed class SyncPlants(IPlantSource source, IPlantStore store)
{
    private const string Prefix = "mauk-";
    private const int MaxFailuresInARow = 20;
    private static readonly TimeSpan Fresh = TimeSpan.FromDays(7);

    public async Task ExecuteAsync(IJobProgress? progress = null, CancellationToken ct = default)
    {
        var listings = await source.ListAsync(ct);
        if (listings.Count == 0) throw new InvalidOperationException("The shop lists no plants.");
        var known = (await store.AllAsync(ct)).ToDictionary(p => p.Id);
        var listed = listings.Select(l => Prefix + l.Key).ToHashSet();

        // a list that suddenly shrank is more likely a broken page than a cleared shop
        if (listed.Count >= known.Count / 2)
            foreach (var plant in known.Values)
                if (plant.Species is { Info: { } info } species && info.Offered != listed.Contains(plant.Id))
                    await store.SaveAsync(plant with { Species = species with { Info = info with { Offered = !info.Offered } } }, ct);

        var due = listings
            .Select(l => (Listing: l, Id: Prefix + l.Key))
            .Where(d => !known.TryGetValue(d.Id, out var p) || p.Version != source.Version || DateTime.UtcNow - p.FetchedAt > Fresh)
            .OrderBy(d => known.TryGetValue(d.Id, out var p) ? p.FetchedAt : DateTime.MinValue)
            .ToList();
        progress?.Report(0, due.Count, $"{listings.Count} Pflanzen im Shop, {due.Count} davon zu holen.");

        var failures = 0;
        var done = 0;
        foreach (var (listing, id) in due)
        {
            try
            {
                var species = await source.FetchAsync(listing, ct);
                await store.SaveAsync(new(id, species is null ? null : species with { Id = id }, DateTime.UtcNow, source.Version), ct);
                failures = 0;
            }
            catch (HttpRequestException) when (++failures < MaxFailuresInARow) { }
            progress?.Report(++done, due.Count, listing.Key);
        }
    }
}
