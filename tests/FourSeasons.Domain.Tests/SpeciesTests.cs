using FourSeasons.Domain.Plants;

namespace FourSeasons.Domain.Tests;

public class SpeciesTests
{
    [Fact]
    public void Every_named_plant_that_flowers_has_a_bloom_shape()
    {
        var missing = Species.All.Where(s => s.BloomMonths.Length > 0 && s.Flower is null).Select(s => s.Id);

        Assert.Empty(missing);
    }
}

public class PlantFilterTests
{
    private static Species Plant(string id, double height, int[] bloom, string color, bool easy = false, params string[] sun) =>
        new(id, id, id, PlantShape.Perennial, 0.5, height, bloom, color, Info: new("u", null, sun, EasyCare: easy));

    private static readonly Species[] Plants =
    [
        Plant("a", 0.3, [6, 7, 8], "#8f82d0", true, "Sonnig"),
        Plant("b", 1.5, [7, 8], "#ffd91a", false, "Halbschattig"),
        Plant("c", 0.6, [5, 6], "#d62b35", true, "Sonnig", "Halbschattig"),
    ];

    [Fact]
    public void Several_months_need_a_plant_that_blooms_in_all_of_them()
    {
        var filter = new PlantFilter();
        filter.SelectMonths(8, 6);

        Assert.Equal(["a"], filter.Apply(Plants, []).Select(s => s.Id));
    }

    [Fact]
    public void Criteria_narrow_each_other_down()
    {
        var filter = new PlantFilter { EasyCare = true };
        filter.Sun.Add("Sonnig");
        filter.Heights.Add(HeightClass.Medium);

        Assert.Equal(["c"], filter.Apply(Plants, []).Select(s => s.Id));
    }

    [Fact]
    public void Favorites_come_first_and_can_be_the_only_ones()
    {
        var filter = new PlantFilter();
        Assert.Equal("c", filter.Apply(Plants, ["c"])[0].Id);

        filter.FavoritesOnly = true;
        Assert.Equal(["c"], filter.Apply(Plants, ["c"]).Select(s => s.Id));
    }

    [Theory]
    [InlineData("#ffd91a", ColorFamily.Yellow)]
    [InlineData("#d62b35", ColorFamily.Red)]
    [InlineData("#5b7fd9", ColorFamily.Blue)]
    [InlineData("#ffffff", ColorFamily.White)]
    [InlineData("#f08cb4", ColorFamily.Pink)]
    [InlineData("#ff8c1a", ColorFamily.Orange)]
    [InlineData("#8a54c4", ColorFamily.Violet)]
    public void A_bloom_colour_belongs_to_a_family(string hex, ColorFamily family) => Assert.Equal(family, PlantFilter.FamilyOf(hex));

    [Fact]
    public void A_favorite_toggles()
    {
        var garden = new Gardens.Garden();
        garden.ToggleFavorite("rose");
        Assert.Contains("rose", garden.Favorites);
        garden.ToggleFavorite("rose");
        Assert.Empty(garden.Favorites);
    }
}
