namespace FourSeasons.Domain.Gardens;

/// <summary>Metres from the origin of the garden; X points east, Y points north.</summary>
public readonly record struct Point(double X, double Y);

public readonly record struct GeoPoint(double Latitude, double Longitude)
{
    private const double MetresPerDegree = 111_200;

    private static double MetresPerDegreeLongitude(double latitude) =>
        111_320 * Math.Cos(latitude * Math.PI / 180);

    /// <summary>Flat projection around this origin; exact enough for a few hundred metres.</summary>
    public Point ToLocal(GeoPoint p) => new(
        Math.Round((p.Longitude - Longitude) * MetresPerDegreeLongitude(Latitude), 2),
        Math.Round((p.Latitude - Latitude) * MetresPerDegree, 2));

    public GeoPoint ToGeo(Point p) => new(
        Latitude + p.Y / MetresPerDegree,
        Longitude + p.X / MetresPerDegreeLongitude(Latitude));
}

public static class Polygon
{
    public static double Area(IReadOnlyList<Point> ring) => Math.Abs(ring
        .Select((p, i) => (p, q: ring[(i + 1) % ring.Count]))
        .Sum(e => e.p.X * e.q.Y - e.q.X * e.p.Y)) / 2;

    public static Point Centre(IReadOnlyList<Point> ring) =>
        new(ring.Average(p => p.X), ring.Average(p => p.Y));

    public static bool Contains(IReadOnlyList<Point> ring, Point p)
    {
        var inside = false;
        for (int i = 0, j = ring.Count - 1; i < ring.Count; j = i++)
            if (ring[i].Y > p.Y != ring[j].Y > p.Y
                && p.X < (ring[j].X - ring[i].X) * (p.Y - ring[i].Y) / (ring[j].Y - ring[i].Y) + ring[i].X)
                inside = !inside;
        return inside;
    }

    /// <summary>The part of a polygon inside the square of half width <paramref name="reach"/> around the origin.</summary>
    public static IReadOnlyList<Point> Clip(IReadOnlyList<Point> ring, double reach)
    {
        IReadOnlyList<Point> result = ring;
        foreach (var (nx, ny) in new[] { (1, 0), (-1, 0), (0, 1), (0, -1) })
        {
            var input = result;
            var output = new List<Point>();
            for (var i = 0; i < input.Count; i++)
            {
                Point a = input[i], b = input[(i + 1) % input.Count];
                double da = reach - (a.X * nx + a.Y * ny), db = reach - (b.X * nx + b.Y * ny);
                if (da >= 0) output.Add(a);
                if (da * db < 0)
                    output.Add(new(a.X + da / (da - db) * (b.X - a.X), a.Y + da / (da - db) * (b.Y - a.Y)));
            }
            result = output;
        }
        return result;
    }
}
