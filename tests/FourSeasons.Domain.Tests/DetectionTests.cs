using FourSeasons.Domain.Detection;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Domain.Tests;

public class DetectionTests
{
    /// <summary>10 × 10 m: the west half green in both photos, the east half grey.</summary>
    private static AerialImage HalfLawn()
    {
        byte[] colour = new byte[40 * 40 * 3], infrared = new byte[40 * 40 * 3];
        for (var i = 0; i < 40 * 40; i++)
        {
            var west = i % 40 < 20;
            (west ? new byte[] { 90, 140, 60 } : [130, 130, 130]).CopyTo(colour, i * 3);
            (west ? new byte[] { 200, 60, 90 } : [130, 130, 130]).CopyTo(infrared, i * 3);
        }
        return new(40, 40, colour, infrared, new(0, 0), new(10, 10));
    }

    [Fact]
    public void Finds_paving_and_leaves_lawn_as_the_ground()
    {
        var items = GroundDetector.Detect(HalfLawn(), [new(0, 0), new(10, 0), new(10, 10), new(0, 10)], []);

        var paving = Assert.Single(items);
        Assert.Equal("paving", paving.Type);
        Assert.InRange(Polygon.Area(paving.Points), 40, 60);
    }

    [Fact]
    public void The_current_state_stays_when_the_plan_changes()
    {
        var garden = new Garden { Items = [new() { Kind = ItemKind.Plant, Points = [new(1, 1)] }] };

        garden.SaveCurrentState();
        garden.Items[0].Points[0] = new(5, 5);
        garden.Items.Add(new() { Kind = ItemKind.Light, Points = [new(2, 2)] });

        Assert.Equal(new Point(1, 1), Assert.Single(garden.Before).Points[0]);
    }
}
