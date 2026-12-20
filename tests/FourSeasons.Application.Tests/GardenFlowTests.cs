using FourSeasons.Application.Ports;
using FourSeasons.Application.UseCases;
using FourSeasons.Domain.Common;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Application.Tests;

public class GardenFlowTests
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;
    private static readonly GeoPoint Here = new(48, 9);
    private readonly InMemoryGardens _gardens = new();

    private static GeoPoint[] Box(double x, double y, double size) =>
        [.. new Point[] { new(x, y), new(x + size, y), new(x + size, y + size), new(x, y + size) }.Select(Here.ToGeo)];

    private Task<Garden> CreateAsync(Survey survey) =>
        new CreateGarden(new Geocoder(), new Cadastre(survey), new DetectGround(new NoImagery()), _gardens)
            .ExecuteAsync("anna", "Some Street 1", Ct);

    [Fact]
    public async Task The_parcel_becomes_the_plot_and_buildings_are_sorted()
    {
        var survey = new Survey(Box(-10, -10, 20),
            [new(Box(-2, -2, 4), "Wohnhaus"), new(Box(4, 4, 3), "Garage"), new(Box(20, 0, 5), "Wohnhaus")], []);

        var garden = await CreateAsync(survey);

        Assert.Equal(400, garden.SquareMetres, 0);
        Assert.Equal([ItemKind.House, ItemKind.Garage, ItemKind.NeighbourBuilding], garden.Items.Select(i => i.Kind));
    }

    [Fact]
    public async Task Without_a_parcel_the_garden_starts_as_a_rectangle() =>
        Assert.Equal(4, (await CreateAsync(new Survey([], [], []))).Boundary.Count);

    [Fact]
    public async Task A_garden_belongs_to_its_owner()
    {
        var garden = await CreateAsync(new Survey([], [], []));
        var gardens = new Gardens(_gardens);

        Assert.Null(await gardens.GetAsync("ben", garden.Id, Ct));
        Assert.False(await gardens.SaveAsync("ben", garden.Id, garden, Ct));
    }

    [Fact]
    public async Task A_refresh_keeps_what_the_user_planted()
    {
        var garden = await CreateAsync(new Survey(Box(-10, -10, 20), [], []));
        garden.Items.Add(new Item { Kind = ItemKind.Plant, Points = [new(1, 1)] });

        await new RefreshSurroundings(new Cadastre(new Survey([], [new(Box(20, 0, 5), "Wohnhaus")], [])), _gardens)
            .ExecuteAsync(Ct);

        Assert.Equal([ItemKind.Plant, ItemKind.NeighbourBuilding], garden.Items.Select(i => i.Kind));
    }

    [Fact]
    public async Task Refuses_an_empty_address() => await Assert.ThrowsAsync<DomainException>(() =>
        new CreateGarden(new Geocoder(), new Cadastre(new Survey([], [], [])), new DetectGround(new NoImagery()), _gardens).ExecuteAsync("anna", " ", Ct));

    private sealed class NoImagery : IAerialImagery
    {
        public Task<AerialPixels?> ReadAsync(GeoPoint low, GeoPoint high, int width, int height,
            CancellationToken ct = default) => Task.FromResult<AerialPixels?>(null);
    }

    private sealed class Geocoder : IGeocoder
    {
        public Task<Place?> FindAsync(string address, CancellationToken ct = default) =>
            Task.FromResult<Place?>(new Place(Here, address));

        public Task<string?> AddressAtAsync(GeoPoint location, CancellationToken ct = default) =>
            Task.FromResult<string?>("Some Street 1");
    }

    private sealed class Cadastre(Survey survey) : ICadastre
    {
        public Task<Survey> SurveyAsync(GeoPoint location, CancellationToken ct = default) => Task.FromResult(survey);
    }
}
