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
