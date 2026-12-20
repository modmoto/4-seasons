namespace FourSeasons.Domain.Gardens;

/// <summary>Heights of the ground on a regular grid, row by row from the south-west corner; flat outside.</summary>
public sealed record Relief(double X, double Y, double Cell, int Columns, int Rows, double[] Heights);

/// <summary>Hills raise and hollows lower the ground; each is round and runs out smoothly.</summary>
public static class Terrain
{
    public const string Hill = "hill", Hollow = "hollow";
    private const double MinCell = 0.25;
    private const int MaxSteps = 160;

    public static double HeightAt(IEnumerable<Item> items, double x, double y) => Mounds(items).Sum(m =>
    {
        var (dx, dy, radius) = (x - m.Points[0].X, y - m.Points[0].Y, Math.Clamp(m.Size, 0.5, 40) / 2);
        var rest = 1 - (dx * dx + dy * dy) / (radius * radius);
        return rest <= 0 ? 0 : (m.Type == Hollow ? -1 : 1) * Math.Clamp(m.Height, 0, 4) * rest * rest;
    });

    /// <summary>Null on level ground.</summary>
    public static Relief? Of(IReadOnlyList<Item> items)
    {
        var mounds = Mounds(items).ToList();
        if (mounds.Count == 0) return null;
        double Reach(Item m) => Math.Clamp(m.Size, 0.5, 40) / 2;
        var west = mounds.Min(m => m.Points[0].X - Reach(m));
        var south = mounds.Min(m => m.Points[0].Y - Reach(m));
        var width = mounds.Max(m => m.Points[0].X + Reach(m)) - west;
        var depth = mounds.Max(m => m.Points[0].Y + Reach(m)) - south;
        var cell = Math.Max(MinCell, Math.Max(width, depth) / MaxSteps);
        var (columns, rows) = ((int)Math.Ceiling(width / cell) + 1, (int)Math.Ceiling(depth / cell) + 1);
        var heights = new double[columns * rows];
        for (var row = 0; row < rows; row++)
            for (var column = 0; column < columns; column++)
                heights[row * columns + column] = Math.Round(HeightAt(mounds, west + column * cell, south + row * cell), 3);
        return new(west, south, cell, columns, rows, heights);
    }

    private static IEnumerable<Item> Mounds(IEnumerable<Item> items) => items.Where(i => i.Kind == ItemKind.Mound && i.Points.Count == 1);
}
