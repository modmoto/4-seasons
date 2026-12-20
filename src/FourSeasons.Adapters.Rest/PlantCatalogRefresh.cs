using FourSeasons.Application.UseCases;

namespace FourSeasons.Adapters.Rest;

/// <summary>The sync process imports plants; this process has to know them too (assistant, calendar, ideas).</summary>
internal sealed class PlantCatalogRefresh(IServiceScopeFactory scopes, ILogger<PlantCatalogRefresh> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromHours(1));
        do
        {
            try
            {
                using var scope = scopes.CreateScope();
                await scope.ServiceProvider.GetRequiredService<PlantCatalog>().LoadAsync(ct);
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                logger.LogWarning(e, "The imported plants could not be loaded.");
            }
        }
        while (await timer.WaitForNextTickAsync(ct));
    }
}
