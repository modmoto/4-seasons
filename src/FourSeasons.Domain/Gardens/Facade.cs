using FourSeasons.Domain.Common;

namespace FourSeasons.Domain.Gardens;

/// <summary>A window or door in a wall: the wall starts at that corner, At is the middle of the opening along it,
/// Sill its lower edge above the floor; all in metres.</summary>
public sealed record Opening(int Wall, double At, double Sill, double Width, double Height, string Type);

/// <summary>The openings of a building. Without own ones a house gets rows of windows and a door to the garden.</summary>
public static class Facade
{
    public const string Window = "window", Door = "door", Sliding = "sliding", Front = "front";
    public const int MaxOpenings = 100;

    public static readonly IReadOnlyList<(string Id, string Name)> Types =
        [(Window, "Fenster"), (Door, "Tür"), (Sliding, "Schiebetür"), (Front, "Glasfront")];

    public static bool Editable(Item item) => item.Kind is ItemKind.House or ItemKind.Garage or ItemKind.Building;

    public static IReadOnlyList<Opening> Of(Item item, Point garden) => item.Openings is { } own
        ? [.. own.Select(o => Fit(item, o))]
        : Default(item, garden);

    /// <summary>Adds an opening in the middle of the wall that faces the garden best.</summary>
    public static int Add(Item item, Point garden, string type)
    {
        var (width, height, sill) = type switch
        {
            Door => (1.0, 2.1, 0.1), Sliding => (2.4, 2.2, 0.1), Front => (3.0, 2.4, 0.1), _ => (1.0, 1.2, 0.85)
        };
        var list = Own(item, garden);
        if (list.Count >= MaxOpenings) throw new DomainException($"Höchstens {MaxOpenings} Fenster und Türen sind möglich.");
        var wall = GardenWall(item, garden) ?? 0;
        list.Add(Fit(item, new(wall, Length(item, wall) / 2, sill, width, height, type)));
        return list.Count - 1;
    }

    public static void Change(Item item, Point garden, int index, Func<Opening, Opening> change)
    {
        var list = Own(item, garden);
        if (index >= 0 && index < list.Count) list[index] = Fit(item, change(list[index]));
    }

    /// <summary>Puts an opening onto the wall next to a spot of the plan.</summary>
    public static void Move(Item item, Point garden, int index, Point to) => Change(item, garden, index, o =>
    {
        var best = Enumerable.Range(0, item.Points.Count).Select(wall =>
        {
            var (a, b) = Ends(item, wall);
            var (dx, dy, length) = (b.X - a.X, b.Y - a.Y, Length(item, wall));
            var along = Math.Clamp(((to.X - a.X) * dx + (to.Y - a.Y) * dy) / length, 0, length);
            var (x, y) = (a.X + dx * along / length, a.Y + dy * along / length);
            return (Wall: wall, Along: along, Distance: Math.Sqrt((to.X - x) * (to.X - x) + (to.Y - y) * (to.Y - y)));
        }).MinBy(c => c.Distance);
        return o with { Wall = best.Wall, At = best.Along };
    });

    public static void Remove(Item item, Point garden, int index)
    {
        var list = Own(item, garden);
        if (index >= 0 && index < list.Count) list.RemoveAt(index);
    }

    /// <summary>The side of the house a wall looks to.</summary>
    public static string Side(Item item, int wall)
    {
        var (x, y) = Outward(item, wall);
        var sector = (int)Math.Round(Math.Atan2(x, y) / (Math.PI / 4));
        return new[] { "Nord", "Nordost", "Ost", "Südost", "Süd", "Südwest", "West", "Nordwest" }[(sector + 8) % 8];
    }

    private static List<Opening> Own(Item item, Point garden) => item.Openings ??= [.. Default(item, garden)];

    private static double HeightOf(Item item) => item.Height > 0 ? item.Height : 3;

    private static (Point A, Point B) Ends(Item item, int wall) => (item.Points[wall], item.Points[(wall + 1) % item.Points.Count]);

    private static double Length(Item item, int wall)
    {
        var (a, b) = Ends(item, wall);
        return Math.Max(0.01, Math.Sqrt((b.X - a.X) * (b.X - a.X) + (b.Y - a.Y) * (b.Y - a.Y)));
    }

    private static (double X, double Y) Outward(Item item, int wall)
    {
        var turn = item.Points.Select((a, i) => item.Points[(i + 1) % item.Points.Count] is var b ? a.X * b.Y - b.X * a.Y : 0).Sum() < 0 ? -1 : 1;
        var (from, to) = Ends(item, wall);
        var length = Length(item, wall);
        return ((to.Y - from.Y) / length * turn, -(to.X - from.X) / length * turn);
    }

    private static Opening Fit(Item item, Opening o)
    {
        var wall = Math.Clamp(o.Wall, 0, item.Points.Count - 1);
        var (length, tall) = (Length(item, wall), HeightOf(item));
        var width = Math.Clamp(o.Width, Math.Min(0.3, length), length);
        var height = Math.Clamp(o.Height, Math.Min(0.3, tall), tall);
        return o with
        {
            Wall = wall,
            Width = Math.Round(width, 2),
            Height = Math.Round(height, 2),
            At = Math.Round(Math.Clamp(o.At, width / 2, Math.Max(width / 2, length - width / 2)), 2),
            Sill = Math.Round(Math.Clamp(o.Sill, 0, tall - height), 2),
        };
    }

    private static int? GardenWall(Item item, Point garden)
    {
        var facing = Enumerable.Range(0, item.Points.Count).Select(wall =>
        {
            var (a, b) = Ends(item, wall);
            var (x, y) = ((a.X + b.X) / 2, (a.Y + b.Y) / 2);
            var (ox, oy) = Outward(item, wall);
            return (Wall: wall, Facing: (garden.X - x) * ox + (garden.Y - y) * oy > 0 && Length(item, wall) > 2,
                Distance: Math.Sqrt((x - garden.X) * (x - garden.X) + (y - garden.Y) * (y - garden.Y)));
        }).Where(w => w.Facing).ToList();
        return facing.Count == 0 ? null : facing.MinBy(w => w.Distance).Wall;
    }

    private static List<Opening> Default(Item item, Point garden)
    {
        var openings = new List<Opening>();
        if (item.Kind is not (ItemKind.House or ItemKind.NeighbourBuilding)) return openings;
        var door = item.Kind == ItemKind.House ? GardenWall(item, garden) : null;
        for (var wall = 0; wall < item.Points.Count && openings.Count < MaxOpenings - 1; wall++)
        {
            var length = Length(item, wall);
            for (var at = 1.5; at < length - 1; at += 2.8)
                for (var middle = 1.45; middle < HeightOf(item) - 0.6 && openings.Count < MaxOpenings - 1; middle += 2.6)
                    if (wall != door || middle >= 2.6 || Math.Abs(at - length / 2) >= 1.3)
                        openings.Add(new(wall, at, Math.Round(middle - 0.6, 2), 1, 1.2, Window));
            if (wall == door) openings.Add(Fit(item, new(wall, length / 2, 0.45, 1, 2.1, Door)));
        }
        return openings;
    }
}
