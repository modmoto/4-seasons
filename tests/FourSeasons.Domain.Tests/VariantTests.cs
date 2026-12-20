using System.Text.Json;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Domain.Tests;

public class VariantTests
{
    private static Garden OnePlant() => new() { Items = [new() { Kind = ItemKind.Plant, Points = [new(1, 1)] }] };

    [Fact]
    public void A_variant_stays_when_the_plan_changes_and_can_be_loaded_again()
    {
        var garden = OnePlant();

        var variant = garden.SaveVariant("Ist-Stand");
        garden.Items[0].Points[0] = new(5, 5);
        garden.Items.Add(new() { Kind = ItemKind.Light, Points = [new(2, 2)] });

        Assert.Equal(new Point(1, 1), Assert.Single(garden.Before).Points[0]);
        garden.LoadVariant(variant.Id);
        Assert.Equal(new Point(1, 1), Assert.Single(garden.Items).Points[0]);
    }

    [Fact]
    public void A_gate_near_the_boundary_snaps_into_it()
    {
        var garden = new Garden { Boundary = [new(0, 0), new(10, 0), new(10, 10), new(0, 10)] };
        garden.Items.Add(new Item { Kind = ItemKind.Object, Type = "metal-gate", Size = 1.4, Points = [new(9.6, 4)] });

        garden.SnapGates();

        Assert.Equal(new Point(10, 4), garden.Items[0].Points[0]);
        Assert.Equal(90, garden.Items[0].Rotation);
    }

    [Fact]
    public void A_variant_remembers_the_fence()
    {
        var garden = OnePlant();
        var variant = garden.SaveVariant("Ist-Stand");
        garden.Fence = "none";

        garden.LoadVariant(variant.Id);

        Assert.Equal("rail", garden.Fence);
    }

    [Fact]
    public void A_saved_current_state_becomes_the_before_variant()
    {
        var old = OnePlant();
        old.Current = [.. old.Items];

        var garden = JsonSerializer.Deserialize<Garden>(JsonSerializer.Serialize(old))!;

        Assert.Equal("Ist-Stand", garden.BeforeVariant?.Name);
        Assert.Null(garden.Current);
    }
}
