using FourSeasons.Domain.Catalog;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Domain.Detection;

/// <summary>
/// An aerial photo of the rectangle <paramref name="Min"/> to <paramref name="Max"/>, three bytes per pixel, first row
/// in the north. <paramref name="Infrared"/> is the colour-infrared photo of the same area: near infrared, red, green.
/// </summary>
public sealed record AerialImage(int Width, int Height, byte[] Colour, byte[] Infrared, Point Min, Point Max);

/// <summary>
/// Suggests ground surfaces and trees from colour, vegetation index and texture. Plain rules, no AI: shadows and
/// tree crowns make it rough, the user corrects the result.
/// </summary>
public static class GroundDetector
{
    private const double Cell = 0.5;
    private const double MinSurface = 4, MinCrown = 0.9, MaxCrown = 4;

    private enum Ground { Outside, Unknown, Tree, Lawn, Paving, Slabs, Gravel, Deck, Soil, Water }

    public static List<Item> Detect(AerialImage image, IReadOnlyList<Point> plot,
        IReadOnlyList<IReadOnlyList<Point>> buildings)
    {
        if (plot.Count < 3) return [];
        double left = plot.Min(p => p.X), top = plot.Max(p => p.Y);
        var columns = (int)Math.Ceiling((plot.Max(p => p.X) - left) / Cell);
        var rows = (int)Math.Ceiling((top - plot.Min(p => p.Y)) / Cell);
        if (columns is < 1 or > 600 || rows is < 1 or > 600) return [];

        Point Corner(int x, int y) => new(Math.Round(left + x * Cell, 2), Math.Round(top - y * Cell, 2));

        var grid = new Ground[columns, rows];
        for (var x = 0; x < columns; x++)
            for (var y = 0; y < rows; y++)
            {
                var centre = new Point(left + (x + 0.5) * Cell, top - (y + 0.5) * Cell);
                grid[x, y] = Polygon.Contains(plot, centre) && !buildings.Any(b => Polygon.Contains(b, centre))
                    ? Classify(image, centre)
                    : Ground.Outside;
            }
        grid = Smooth(Smooth(grid));

        var items = new List<Item>();
        foreach (var region in Regions(grid).Where(r => r.Ground == Ground.Tree))
            items.AddRange(Crowns(region.Cells).Select(c => Tree(Corner(0, 0), c)));

        // what a crown or a shadow hides is most likely the same as next to it
        Fill(grid, g => g is Ground.Tree or Ground.Unknown);

        var surfaces = Regions(grid)
            .Where(r => r.Ground is not (Ground.Tree or Ground.Unknown) && r.Cells.Count * Cell * Cell >= MinSurface)
            .OrderByDescending(r => r.Cells.Count) // smaller areas lie on top of the ones around them
            .Select(r => (r.Ground, Inside: Corner(r.Cells.First().X, r.Cells.First().Y) is var c
                    ? new Point(c.X + Cell / 2, c.Y - Cell / 2) : default,
                Item: Surfaced(r.Ground, Simplify(Outline(r.Cells).Select(p => Corner(p.X, p.Y)).ToList(), 0.6))))
            .Where(s => s.Item.Points.Count is >= 3 and <= Garden.MaxCorners)
            .ToList();
        // lawn is the ground anyway; it is only listed where another surface would otherwise cover it
        var needed = surfaces.Where(s => s.Ground != Ground.Lawn
            || surfaces.Any(o => o.Ground != Ground.Lawn && Polygon.Contains(o.Item.Points, s.Inside)));
        return [.. needed.Select(s => s.Item), .. items];
    }

    private static Ground Classify(AerialImage image, Point at)
    {
        var px = (int)((at.X - image.Min.X) / (image.Max.X - image.Min.X) * image.Width);
        var py = (int)((image.Max.Y - at.Y) / (image.Max.Y - image.Min.Y) * image.Height);
        if (px < 0 || py < 0 || px >= image.Width || py >= image.Height) return Ground.Unknown;

        double r = 0, g = 0, b = 0, nir = 0, red = 0, sum = 0, squares = 0;
        var n = 0;
        for (var y = Math.Max(0, py - 2); y <= Math.Min(image.Height - 1, py + 2); y++)
            for (var x = Math.Max(0, px - 2); x <= Math.Min(image.Width - 1, px + 2); x++)
            {
                var i = (y * image.Width + x) * 3;
                r += image.Colour[i];
                g += image.Colour[i + 1];
                b += image.Colour[i + 2];
                nir += image.Infrared[i];
                red += image.Infrared[i + 1];
                var light = (image.Colour[i] + image.Colour[i + 1] + image.Colour[i + 2]) / 765.0;
                sum += light;
                squares += light * light;
                n++;
            }
        (r, g, b) = (r / n / 255, g / n / 255, b / n / 255);
        var brightness = sum / n;
        var roughness = Math.Sqrt(Math.Max(0, squares / n - brightness * brightness));
        var vegetation = (nir - red) / Math.Max(1, nir + red);
        var max = Math.Max(r, Math.Max(g, b));
        var saturation = max == 0 ? 0 : (max - Math.Min(r, Math.Min(g, b))) / max;

        // thresholds measured on summer photos: crowns are greener than grass, which is often dry and pale
        if (brightness < 0.27) return vegetation > 0.25 ? Ground.Tree : Ground.Unknown;
        if (vegetation > 0.17 && brightness < 0.43 && roughness > 0.007) return Ground.Tree;
        if (vegetation > 0.005) return Ground.Lawn;
        if (saturation > 0.35 && b > r * 1.35) return Ground.Water;
        if (saturation > 0.3 && r > b * 1.35 && brightness < 0.6) return Ground.Deck;
        if (brightness > 0.68) return Ground.Slabs;
        if (r > b * 1.15) return Ground.Soil;
        return roughness > 0.07 ? Ground.Gravel : Ground.Paving;
    }

    /// <summary>Every cell takes the most frequent kind of its neighbourhood, which removes single specks.</summary>
    private static Ground[,] Smooth(Ground[,] grid)
    {
        var result = (Ground[,])grid.Clone();
        for (var x = 0; x < grid.GetLength(0); x++)
            for (var y = 0; y < grid.GetLength(1); y++)
                if (grid[x, y] != Ground.Outside)
                    result[x, y] = Neighbourhood(grid, x, y).Where(g => g != Ground.Outside)
                        .GroupBy(g => g).OrderByDescending(g => g.Count()).ThenByDescending(g => g.Key == grid[x, y])
                        .First().Key;
        return result;
    }

    private static IEnumerable<Ground> Neighbourhood(Ground[,] grid, int x, int y)
    {
        for (var i = Math.Max(0, x - 1); i <= Math.Min(grid.GetLength(0) - 1, x + 1); i++)
            for (var j = Math.Max(0, y - 1); j <= Math.Min(grid.GetLength(1) - 1, y + 1); j++)
                yield return grid[i, j];
    }

    private static void Fill(Ground[,] grid, Func<Ground, bool> hidden)
    {
        while (true)
        {
            var changes = new List<(int X, int Y, Ground Ground)>();
            for (var x = 0; x < grid.GetLength(0); x++)
                for (var y = 0; y < grid.GetLength(1); y++)
                {
                    if (!hidden(grid[x, y])) continue;
                    var known = Neighbourhood(grid, x, y).Where(g => g != Ground.Outside && !hidden(g)).ToList();
                    if (known.Count > 0)
                        changes.Add((x, y, known.GroupBy(g => g).OrderByDescending(g => g.Count()).First().Key));
                }
            if (changes.Count == 0) return;
            foreach (var (x, y, ground) in changes) grid[x, y] = ground;
        }
    }

    private static IEnumerable<(Ground Ground, HashSet<(int X, int Y)> Cells)> Regions(Ground[,] grid)
    {
        var seen = new HashSet<(int, int)>();
        for (var x = 0; x < grid.GetLength(0); x++)
            for (var y = 0; y < grid.GetLength(1); y++)
            {
                if (grid[x, y] == Ground.Outside || !seen.Add((x, y))) continue;
                var cells = new HashSet<(int X, int Y)>();
                var open = new Stack<(int X, int Y)>([(x, y)]);
                while (open.TryPop(out var c))
                {
                    cells.Add(c);
                    foreach (var (i, j) in new[] { (c.X + 1, c.Y), (c.X - 1, c.Y), (c.X, c.Y + 1), (c.X, c.Y - 1) })
                        if (i >= 0 && j >= 0 && i < grid.GetLength(0) && j < grid.GetLength(1)
                            && grid[i, j] == grid[x, y] && seen.Add((i, j)))
                            open.Push((i, j));
                }
                yield return (grid[x, y], cells);
            }
    }

    /// <summary>Covers a region of tree crowns with circles, largest first; centre and radius in cells.</summary>
    private static IEnumerable<(double X, double Y, double Radius)> Crowns(HashSet<(int X, int Y)> region)
    {
        var left = new HashSet<(int X, int Y)>(region);
        var edge = region.SelectMany(c => new[] { (c.X + 1, c.Y), (c.X - 1, c.Y), (c.X, c.Y + 1), (c.X, c.Y - 1) })
            .Where(c => !region.Contains(c)).Distinct().ToList();
        var depth = region.ToDictionary(c => c,
            c => edge.Min(e => Math.Sqrt(Math.Pow(c.X - e.Item1, 2) + Math.Pow(c.Y - e.Item2, 2))) - 0.5);
        while (left.Count > 0)
        {
            var centre = left.MaxBy(c => depth[c]);
            var radius = Math.Min(Math.Max(depth[centre], 1), MaxCrown / Cell);
            if (radius * Cell < MinCrown) yield break;
            yield return (centre.X + 0.5, centre.Y + 0.5, radius);
            left.RemoveWhere(c => Math.Pow(c.X - centre.X, 2) + Math.Pow(c.Y - centre.Y, 2) <= Math.Pow(radius * 1.4, 2));
        }
    }

    private static Item Tree(Point topLeft, (double X, double Y, double Radius) crown)
    {
        var size = Math.Round(crown.Radius * Cell * 2, 1);
        var species = size >= 2.5 ? "tree" : "shrub";
        return new Item
        {
            Kind = ItemKind.Plant,
            SpeciesId = species,
            Name = species == "tree" ? "Baum" : "Strauch",
            Size = size,
            Height = Math.Round(species == "tree" ? Math.Min(8, size * 1.2) : Math.Min(2, size), 1),
            Points = [new(Math.Round(topLeft.X + crown.X * Cell, 2), Math.Round(topLeft.Y - crown.Y * Cell, 2))],
            Detected = true,
        };
    }

    private static Item Surfaced(Ground ground, List<Point> points)
    {
        var surface = Surface.Find(ground.ToString().ToLowerInvariant());
        return new Item
        {
            Kind = ItemKind.Surface, Type = surface.Id, Name = surface.Name, Points = points, Height = 0, Detected = true,
        };
    }

    /// <summary>The outer border of a region, as corners between cells.</summary>
    private static List<(int X, int Y)> Outline(HashSet<(int X, int Y)> cells)
    {
        // every side without a neighbour, directed clockwise around the region
        var sides = new Dictionary<(int, int), List<(int X, int Y)>>();
        void Side(int x1, int y1, int x2, int y2)
        {
            if (!sides.TryGetValue((x1, y1), out var ends)) sides[(x1, y1)] = ends = [];
            ends.Add((x2, y2));
        }
        foreach (var (x, y) in cells)
        {
            if (!cells.Contains((x, y - 1))) Side(x, y, x + 1, y);
            if (!cells.Contains((x + 1, y))) Side(x + 1, y, x + 1, y + 1);
            if (!cells.Contains((x, y + 1))) Side(x + 1, y + 1, x, y + 1);
            if (!cells.Contains((x - 1, y))) Side(x, y + 1, x, y);
        }
        var longest = new List<(int X, int Y)>();
        while (sides.Count > 0)
        {
            var loop = new List<(int X, int Y)>();
            var at = sides.Keys.First();
            while (sides.TryGetValue(at, out var ends))
            {
                var next = ends[^1];
                ends.RemoveAt(ends.Count - 1);
                if (ends.Count == 0) sides.Remove(at);
                loop.Add(next);
                at = next;
            }
            if (loop.Count > longest.Count) longest = loop;
        }
        return longest;
    }

    /// <summary>Douglas-Peucker on a closed ring: turns the staircase of the cells into straight edges.</summary>
    private static List<Point> Simplify(List<Point> ring, double tolerance)
    {
        if (ring.Count < 4) return ring;
        var far = Enumerable.Range(0, ring.Count)
            .MaxBy(i => Math.Pow(ring[i].X - ring[0].X, 2) + Math.Pow(ring[i].Y - ring[0].Y, 2));
        return [.. Chain(ring[..(far + 1)]).SkipLast(1), .. Chain([.. ring[far..], ring[0]]).SkipLast(1)];

        List<Point> Chain(List<Point> line)
        {
            if (line.Count < 3) return line;
            Point a = line[0], b = line[^1];
            double dx = b.X - a.X, dy = b.Y - a.Y, length = Math.Max(1e-9, Math.Sqrt(dx * dx + dy * dy));
            double Distance(Point p) => Math.Abs(dx * (p.Y - a.Y) - dy * (p.X - a.X)) / length;
            var index = Enumerable.Range(1, line.Count - 2).MaxBy(i => Distance(line[i]));
            if (Distance(line[index]) <= tolerance) return [a, b];
            return [.. Chain(line[..(index + 1)]).SkipLast(1), .. Chain(line[index..])];
        }
    }
}
