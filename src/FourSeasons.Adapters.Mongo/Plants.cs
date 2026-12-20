using System.Text.Json;
using MongoDB.Driver;
using FourSeasons.Application.Ports;
using FourSeasons.Domain.Plants;

namespace FourSeasons.Adapters.Mongo;

internal sealed class PlantDoc
{
    public string Id { get; set; } = "";
    public string? Json { get; set; }
    public DateTime FetchedAt { get; set; }
    public int Version { get; set; }
}

internal sealed class PlantStore(MongoContext context) : IPlantStore
{
    public async Task<IReadOnlyList<StoredPlant>> AllAsync(CancellationToken ct = default) =>
        [.. (await context.Plants.Find(_ => true).ToListAsync(ct)).Select(d => new StoredPlant(
            d.Id, d.Json is null ? null : JsonSerializer.Deserialize<Species>(d.Json), d.FetchedAt, d.Version))];

    public Task SaveAsync(StoredPlant plant, CancellationToken ct = default) =>
        context.Plants.ReplaceOneAsync(d => d.Id == plant.Id, new PlantDoc
        {
            Id = plant.Id,
            Json = plant.Species is null ? null : JsonSerializer.Serialize(plant.Species),
            FetchedAt = plant.FetchedAt,
            Version = plant.Version,
        }, new ReplaceOptions { IsUpsert = true }, ct);
}
