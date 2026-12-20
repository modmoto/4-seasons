using FourSeasons.Domain.Common;
using FourSeasons.Domain.Gardens;
using FourSeasons.Domain.Ideas;

namespace FourSeasons.Domain.Tests;

public class IdeaTests
{
    [Fact]
    public void A_recognised_plant_hands_its_look_to_the_plan()
    {
        var idea = new Idea();
        idea.Describe(name: "Pfingstrose", speciesId: "peony", color: "#aa2255", bloomMonths: [5, 6]);
        var item = new Item { Kind = ItemKind.Plant, SpeciesId = "peony" };

        idea.ApplyTo(item);

        Assert.Equal(("Pfingstrose", "#aa2255"), (item.PlantName, item.Color));
        Assert.Equal([5, 6], item.BloomMonths);
    }

    [Fact]
    public void A_species_and_an_object_replace_each_other()
    {
        var idea = new Idea();
        idea.Describe(speciesId: "peony", note: "Eingang");

        idea.Describe(objectType: "chair");

        Assert.Equal((null, "chair", "Eingang"), (idea.SpeciesId, idea.ObjectType, idea.Note));
    }

    [Fact]
    public void Unknown_things_are_turned_down()
    {
        Assert.Throws<DomainException>(() => new Idea().Describe(speciesId: "nope"));
        Assert.Throws<DomainException>(() => new Idea().Describe(objectType: "nope"));
    }
}
