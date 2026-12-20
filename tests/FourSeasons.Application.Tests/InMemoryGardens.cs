using FourSeasons.Application.Ports;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Application.Tests;

internal sealed class InMemoryGardens : IGardenRepository
{
    private readonly Dictionary<Guid, StoredGarden> _all = [];

    public Task<IReadOnlyList<Garden>> ListAsync(string owner, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<Garden>>([.. _all.Values.Where(s => s.Owner == owner).Select(s => s.Garden)]);

    public Task<Garden?> GetAsync(string owner, Guid id, CancellationToken ct = default) =>
        Task.FromResult(_all.TryGetValue(id, out var s) && s.Owner == owner ? s.Garden : null);

    public Task SaveAsync(string owner, Garden garden, CancellationToken ct = default)
    {
        _all[garden.Id] = new(owner, garden);
        return Task.CompletedTask;
    }

    public Task DeleteAsync(string owner, Guid id, CancellationToken ct = default)
    {
        _all.Remove(id);
        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<StoredGarden>> AllAsync(CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<StoredGarden>>([.. _all.Values]);
}
