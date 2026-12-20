using FourSeasons.Domain.Common;
using FourSeasons.Domain.Gardens;
using FourSeasons.Domain.Plants;

namespace FourSeasons.Domain.Tests;

public class GardenTests
{
    private static List<Point> Square(double size) => [new(0, 0), new(size, 0), new(size, size), new(0, size)];

    [Fact]
    public void Measures_the_plot() => Assert.Equal(4, new Garden { Boundary = Square(2) }.SquareMetres);

    [Fact]
    public void Refuses_a_plot_with_two_corners() =>
        Assert.Throws<DomainException>(() => new Garden { Name = "G", Boundary = [new(0, 0), new(1, 1)] }.Validate());

    [Fact]
    public void Refuses_a_plant_with_an_outline() => Assert.Throws<DomainException>(() => new Garden
    {
        Name = "G", Boundary = Square(2), Items = [new Item { Kind = ItemKind.Plant, Points = Square(1) }],
    }.Validate());

    [Fact]
    public void Projects_there_and_back()
    {
        var origin = new GeoPoint(48, 9);

        var back = origin.ToLocal(origin.ToGeo(new Point(120, -45)));

        Assert.Equal(new Point(120, -45), back);
    }

    [Fact]
    public void Clips_a_long_street_to_the_surroundings()
    {
        var clipped = Polygon.Clip([new(-500, -2), new(500, -2), new(500, 2), new(-500, 2)], 60);

        Assert.Equal(480, Polygon.Area(clipped), 3);
    }

    [Theory]
    [InlineData(1, false, false)]
    [InlineData(4, true, true)]
    [InlineData(7, true, false)]
    public void An_apple_tree_blooms_in_spring(int month, bool leaves, bool bloom)
    {
        var look = Species.Find("apple")!.In(month);

        Assert.Equal((leaves, bloom), (look.Leaf is not null, look.Bloom is not null));
    }

    [Fact]
    public void A_bulb_disappears_after_flowering() => Assert.True(Species.Find("tulip")!.In(8).Hidden);

    [Fact]
    public void Own_bloom_months_replace_those_of_the_species() =>
        Assert.NotNull(Species.Find("apple")!.In(9, [9]).Bloom);
}
