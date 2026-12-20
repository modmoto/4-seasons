using FourSeasons.Adapters.Mauk;
using FourSeasons.Application.Ports;
using FourSeasons.Application.UseCases;
using FourSeasons.Domain.Plants;

namespace FourSeasons.Application.Tests;

public class PlantTests
{
    private const string Page = """
        <h1>Test-Aster</h1> <h2>Aster exempli &#39;Probe&#39;</h2>
        <a href="/content/files/1/Aster-684x500-proportionalexact.webp"></a>
        <div id="description">
        <div class="title">Standort</div> <div class="subtitle">Sonnig</div>
        <div class="title">Frosthart</div> <div class="subtitle">Frosthart</div>
        <div class="margin-bottom-30"> <p>Eine Staude, die ab November mit blauvioletten Bl&#252;ten aufwartet.</p> </div>
        <strong class="x article-text-headline">Wuchs</strong><br/> <p>etwa 30 cm bis 1,2 m hoch und 20 cm bis 40 cm breit.</p> </div>
        <strong class="x article-text-headline">Bl&#252;te</strong><br/> <p>Von November bis Januar.</p> </div>
        """;

    [Fact]
    public void Reads_a_plant_from_the_article_page()
    {
        var plant = MaukPage.Read(Page, new("test-aster", "flower"))!;

        Assert.Equal("Aster exempli 'Probe'", plant.Latin);
        Assert.Equal([11, 12, 1], plant.BloomMonths);
        Assert.Equal("#6a55c2", plant.BloomColor);
        Assert.Equal((0.4, 1.2), (plant.Size, plant.Height));
        Assert.Equal(PlantShape.Perennial, plant.Shape);
        Assert.Equal(["Sonnig"], plant.Info!.Sun);
        Assert.True(plant.Info.Hardy);
        Assert.Equal("Aster", plant.Genus);
        Assert.Equal("perennial", plant.Info.Lifecycle);
        Assert.Equal("mehrjährig", plant.Info.LifecycleName);
        Assert.EndsWith("Aster-684x500-proportionalexact.webp", plant.Info.Image);
    }

    [Fact]
    public async Task A_dropped_plant_stays_but_is_no_longer_offered()
    {
        var shop = new Shop { Keys = ["a", "b"] };
        var store = new Store();
        var sync = new SyncPlants(shop, store);
        await sync.ExecuteAsync(null, TestContext.Current.CancellationToken);

        shop.Keys = ["a"];
        await sync.ExecuteAsync(null, TestContext.Current.CancellationToken);

        Assert.False(store.Plants["mauk-b"].Species!.Info!.Offered);
        Assert.True(store.Plants["mauk-a"].Species!.Info!.Offered);
        Assert.Equal(2, shop.Fetches);
    }

    private sealed class Shop : IPlantSource
    {
        public int Version => 1;
        public string[] Keys = [];
        public int Fetches;

        public Task<IReadOnlyList<PlantListing>> ListAsync(CancellationToken ct = default) =>
            Task.FromResult<IReadOnlyList<PlantListing>>([.. Keys.Select(k => new PlantListing(k, "flower"))]);

        public Task<Species?> FetchAsync(PlantListing listing, CancellationToken ct = default)
        {
            Fetches++;
            return Task.FromResult<Species?>(new(listing.Key, listing.Key, "", PlantShape.Perennial, 1, 1, [5], "#ffffff",
                Info: new("https://example.org", null, [])));
        }
    }

    private sealed class Store : IPlantStore
    {
        public readonly Dictionary<string, StoredPlant> Plants = [];

        public Task<IReadOnlyList<StoredPlant>> AllAsync(CancellationToken ct = default) =>
            Task.FromResult<IReadOnlyList<StoredPlant>>([.. Plants.Values]);

        public Task SaveAsync(StoredPlant plant, CancellationToken ct = default)
        {
            Plants[plant.Id] = plant;
            return Task.CompletedTask;
        }
    }
}
