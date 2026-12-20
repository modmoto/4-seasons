using System.Text.Json.Serialization;
using FourSeasons.Domain.Care;
using FourSeasons.Domain.Common;

namespace FourSeasons.Domain.Gardens;

[JsonConverter(typeof(JsonStringEnumConverter<ItemKind>))]
public enum ItemKind { House, Building, Garage, Surface, Bed, Plant, Light, Object, NeighbourBuilding, Street }

/// <summary>Everything on or around the plot: an area (three or more points) or a single spot (plant, object, light).</summary>
public sealed class Item
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public ItemKind Kind { get; set; }
    public string Name { get; set; } = "";
    public List<Point> Points { get; set; } = [];

    /// <summary>Which ground surface or object this is, see <see cref="Catalog.Surface"/> and <see cref="Catalog.Furnishing"/>.</summary>
    public string? Type { get; set; }

    /// <summary>Species of a plant or of the plants filling a bed.</summary>
    public string? SpeciesId { get; set; }

    /// <summary>Diameter of a plant, width of an object.</summary>
    public double Size { get; set; } = 1;

    public double Depth { get; set; } = 1;

    /// <summary>Degrees, counter-clockwise seen from above.</summary>
    public double Rotation { get; set; }

    public double Height { get; set; } = 1;

    /// <summary>Name of a species the catalogue does not know; <see cref="SpeciesId"/> then only gives the shape.</summary>
    public string? PlantName { get; set; }

    /// <summary>Own bloom months and colour, when the plant differs from its species.</summary>
    public List<int>? BloomMonths { get; set; }
    public string? Color { get; set; }

    /// <summary>Own care tasks; null means those of the species.</summary>
    public List<CareTask>? Care { get; set; }

    /// <summary>Suggested from the aerial photo; the next detection replaces these.</summary>
    public bool Detected { get; set; }

    /// <summary>Added by an AI assistant and not yet accepted by the user.</summary>
    public bool Suggested { get; set; }

    /// <summary>Turns a single plant into an area of the same size, whose corners can then be moved.</summary>
    public void ToFreeform()
    {
        if (Kind != ItemKind.Plant || Points.Count != 1) return;
        var (centre, radius) = (Points[0], Size / 2);
        Points = [.. Enumerable.Range(0, 8).Select(i => new Point(
            Math.Round(centre.X + radius * Math.Cos(i * Math.PI / 4), 2),
            Math.Round(centre.Y + radius * Math.Sin(i * Math.PI / 4), 2)))];
        Kind = ItemKind.Bed;
    }

    public Item Copy()
    {
        var copy = (Item)MemberwiseClone();
        copy.Points = [.. Points];
        copy.BloomMonths = BloomMonths is null ? null : [.. BloomMonths];
        copy.Care = Care is null ? null : [.. Care];
        return copy;
    }

    [JsonIgnore] public bool IsSpot => Kind is ItemKind.Plant or ItemKind.Light or ItemKind.Object;

    /// <summary>Loaded from the cadastre around the plot; not edited by hand.</summary>
    [JsonIgnore] public bool IsSurrounding => Kind is ItemKind.NeighbourBuilding or ItemKind.Street;
}

/// <summary>A property with everything on and around it.</summary>
public sealed class Garden
{
    public const int MaxItems = 2000;
    public const int MaxCorners = 500;

    /// <summary>Counts the saves, so that nobody overwrites a change made elsewhere.</summary>
    public int Revision { get; set; }

    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";

    /// <summary>Where the local coordinates start.</summary>
    public GeoPoint Origin { get; set; }

    public List<Point> Boundary { get; set; } = [];
    public List<Item> Items { get; set; } = [];

    /// <summary>The garden as it is today, kept to compare the plan against it; null until saved.</summary>
    public List<Item>? Current { get; set; }

    /// <summary>What "before" shows: today's garden within today's surroundings.</summary>
    [JsonIgnore] public IReadOnlyList<Item> Before => [.. Items.Where(i => i.IsSurrounding), .. Current ?? []];

    public void SaveCurrentState() => Current = [.. Items.Where(i => !i.IsSurrounding).Select(i => i.Copy())];

    [JsonIgnore] public double SquareMetres => Polygon.Area(Boundary);

    public void Validate()
    {
        if (string.IsNullOrWhiteSpace(Name) || Name.Length > 200) throw new DomainException("Der Garten braucht einen Namen.");
        if (Boundary.Count is < 3 or > MaxCorners) throw new DomainException("Das Grundstück braucht mindestens drei Ecken.");
        if (Items.Count > MaxItems || Current?.Count > MaxItems) throw new DomainException("Zu viele Objekte in einem Garten.");
        foreach (var item in Items.Concat(Current ?? []))
            if (item.IsSpot ? item.Points.Count != 1 : item.Points.Count is < 3 or > MaxCorners)
                throw new DomainException($"{item.Name} hat eine ungültige Form.");
        foreach (var item in Items)
            if (item.Care is { } care && (care.Count > CareTask.MaxPerItem || care.Any(t =>
                    t.Month is < 1 or > 12 || t.Day is < 1 or > CareTask.MaxDay || t.Note?.Length > 100)))
                throw new DomainException($"{item.Name} hat eine ungültige Pflegeaufgabe.");
    }

    public void ReplaceSurroundings(IEnumerable<Item> surroundings)
    {
        Items.RemoveAll(i => i.IsSurrounding);
        Items.AddRange(surroundings.Where(i => i.IsSurrounding));
    }
}
