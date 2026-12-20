using FourSeasons.Domain.Care;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Domain.Tests;

public class CareTests
{
    private static Item Rose() => new() { Kind = ItemKind.Plant, SpeciesId = "rose", Points = [new(0, 0)], Size = 2 };

    [Fact]
    public void Plants_of_one_species_share_an_entry_and_own_tasks_replace_the_defaults()
    {
        var own = Rose();
        own.Care = [new(CareKind.Other, 5, 3, "Blattläuse prüfen")];

        var entries = CareCalendar.Of([Rose(), Rose(), own]);

        Assert.Equal(2, entries.Single(e => e.Month == 3).Plants);
        Assert.Equal("Blattläuse prüfen: Rose", entries.Single(e => e.Month == 5).Title);
    }

    [Fact]
    public void A_round_plant_becomes_an_area_with_corners()
    {
        var rose = Rose();

        rose.ToFreeform();

        Assert.Equal(ItemKind.Bed, rose.Kind);
        Assert.Equal(8, rose.Points.Count);
        Assert.InRange(Polygon.Area(rose.Points), 2.5, 3.2);
    }
}
