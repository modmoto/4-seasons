using FourSeasons.Domain.Gardens;

namespace FourSeasons.Domain.Tests;

public class FacadeTests
{
    private static readonly Point Garden = new(5, -10);

    private static Item House() =>
        new() { Kind = ItemKind.House, Height = 6, Points = [new(0, 0), new(10, 0), new(10, 8), new(0, 8)] };

    [Fact]
    public void A_house_has_windows_and_one_door_to_the_garden()
    {
        var openings = Facade.Of(House(), Garden);

        var door = Assert.Single(openings, o => o.Type == Facade.Door);
        Assert.Equal("Süd", Facade.Side(House(), door.Wall));
        Assert.Contains(openings, o => o.Type == Facade.Window);
    }

    [Fact]
    public void Looking_does_not_change_the_house()
    {
        var house = House();
        Facade.Of(house, Garden);

        Assert.Null(house.Openings);
    }

    [Fact]
    public void A_moved_opening_lands_on_the_nearest_wall()
    {
        var house = House();
        var index = Facade.Add(house, Garden, Facade.Sliding);

        Facade.Move(house, Garden, index, new(11, 6));

        var moved = house.Openings![index];
        Assert.Equal((1, 6.0), (moved.Wall, moved.At));
    }

    [Fact]
    public void An_opening_stays_inside_its_wall()
    {
        var house = House();
        var index = Facade.Add(house, Garden, Facade.Front);

        Facade.Change(house, Garden, index, o => o with { Width = 50, Height = 50, Sill = 4 });

        var front = house.Openings![index];
        Assert.Equal((10.0, 6.0, 0.0, 5.0), (front.Width, front.Height, front.Sill, front.At));
    }
}
