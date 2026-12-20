using System.Text.Json;
using MongoDB.Driver;
using FourSeasons.Application.Ports;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Adapters.Mongo;

internal sealed class GardenDoc
{
    public Guid Id { get; set; }
    public string Owner { get; set; } = "";
    public DateTime UpdatedAt { get; set; }

    /// <summary>The garden as JSON, the same shape the API uses.</summary>
    public string Json { get; set; } = "";
}

internal sealed class GardenRepository(MongoContext context) : IGardenRepository
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private static Garden Read(GardenDoc doc) => JsonSerializer.Deserialize<Garden>(doc.Json, Json)!;

    public async Task<IReadOnlyList<Garden>> ListAsync(string owner, CancellationToken ct = default) =>
        [.. (await context.Gardens.Find(d => d.Owner == owner).SortByDescending(d => d.UpdatedAt).ToListAsync(ct)).Select(Read)];

    public async Task<Garden?> GetAsync(string owner, Guid id, CancellationToken ct = default) =>
        await context.Gardens.Find(d => d.Id == id && d.Owner == owner).FirstOrDefaultAsync(ct) is { } doc ? Read(doc) : null;

    public Task SaveAsync(string owner, Garden garden, CancellationToken ct = default) =>
        context.Gardens.ReplaceOneAsync(d => d.Id == garden.Id && d.Owner == owner,
            new GardenDoc
            {
                Id = garden.Id, Owner = owner, UpdatedAt = DateTime.UtcNow, Json = JsonSerializer.Serialize(garden, Json),
            },
            new ReplaceOptions { IsUpsert = true }, ct);

    public Task DeleteAsync(string owner, Guid id, CancellationToken ct = default) =>
        context.Gardens.DeleteOneAsync(d => d.Id == id && d.Owner == owner, ct);

    public async Task<IReadOnlyList<StoredGarden>> AllAsync(CancellationToken ct = default) =>
        [.. (await context.Gardens.Find(_ => true).ToListAsync(ct)).Select(d => new StoredGarden(d.Owner, Read(d)))];
}
