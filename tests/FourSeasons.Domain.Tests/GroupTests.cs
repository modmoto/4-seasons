using FourSeasons.Domain.Gardens;

namespace FourSeasons.Domain.Tests;

public class GroupTests
{
    [Fact]
    public void Grouped_things_move_together_and_the_street_stays()
    {
        Item plant = new() { Kind = ItemKind.Plant, Points = [new(1, 1)] },
            street = new() { Kind = ItemKind.Street, Points = [new(0, 0), new(1, 0), new(1, 1)] };
        var garden = new Garden { Items = [plant, street] };

        var name = garden.GroupItems([plant.Id, street.Id]);
        garden.Move([plant.Id, street.Id], 2, -1);

        Assert.Equal((name, null), (plant.Group, street.Group));
        Assert.Equal(new Point(3, 0), plant.Points[0]);
        Assert.Equal(new Point(0, 0), street.Points[0]);
    }
}
