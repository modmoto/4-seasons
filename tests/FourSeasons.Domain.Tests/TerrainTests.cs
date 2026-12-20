using FourSeasons.Domain.Gardens;

namespace FourSeasons.Domain.Tests;

public class TerrainTests
{
    private static Item Mound(string type, double height) =>
        new() { Kind = ItemKind.Mound, Type = type, Size = 4, Height = height, Points = [new(0, 0)] };

    [Fact]
    public void A_hill_is_highest_in_the_middle_and_level_outside()
    {
        Item[] items = [Mound(Terrain.Hill, 1)];

        Assert.Equal(1, Terrain.HeightAt(items, 0, 0));
        Assert.Equal(0, Terrain.HeightAt(items, 2, 0));
        Assert.InRange(Terrain.HeightAt(items, 1, 0), 0.5, 0.6);
    }

    [Fact]
    public void A_hollow_goes_down() => Assert.Equal(-0.5, Terrain.HeightAt([Mound(Terrain.Hollow, 0.5)], 0, 0));

    [Fact]
    public void Level_ground_has_no_relief() => Assert.Null(Terrain.Of([]));
}
