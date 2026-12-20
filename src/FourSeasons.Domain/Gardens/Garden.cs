using FourSeasons.Domain.Catalog;
using System.Text.Json.Serialization;
using FourSeasons.Domain.Care;
using FourSeasons.Domain.Common;

namespace FourSeasons.Domain.Gardens;

[JsonConverter(typeof(JsonStringEnumConverter<ItemKind>))]
public enum ItemKind { House, Building, Garage, Surface, Bed, Plant, Light, Object, NeighbourBuilding, Street, Annex, Mound }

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

    /// <summary>A gate or door standing open.</summary>
    public bool Open { get; set; }

    public double Height { get; set; } = 1;

    /// <summary>Name of a species the catalogue does not know; <see cref="SpeciesId"/> then only gives the shape.</summary>
    public string? PlantName { get; set; }

    /// <summary>Lower edge above the ground, for parts of the house one can walk under.</summary>
    public double Elevation { get; set; }

    /// <summary>Own bloom months and colour, when the plant differs from its species.</summary>
    public List<int>? BloomMonths { get; set; }
    public string? Color { get; set; }

    /// <summary>Own care tasks; null means those of the species.</summary>
    public List<CareTask>? Care { get; set; }

    /// <summary>Suggested from the aerial photo; the next detection replaces these.</summary>
    public bool Detected { get; set; }

    /// <summary>Name of the group it moves with, such as a bed border; null when on its own.</summary>
    public string? Group { get; set; }

    /// <summary>Added by an AI assistant and not yet accepted by the user.</summary>
    public bool Suggested { get; set; }

    /// <summary>Own windows and doors of a building; null while it has the usual ones.</summary>
    public List<Opening>? Openings { get; set; }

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
        copy.Openings = Openings is null ? null : [.. Openings];
        copy.BloomMonths = BloomMonths is null ? null : [.. BloomMonths];
        copy.Care = Care is null ? null : [.. Care];
        return copy;
    }

    [JsonIgnore] public bool IsSpot => Kind is ItemKind.Plant or ItemKind.Light or ItemKind.Object or ItemKind.Mound;

    /// <summary>Loaded from the cadastre around the plot; not edited by hand.</summary>
    [JsonIgnore] public bool IsSurrounding => Kind is ItemKind.NeighbourBuilding or ItemKind.Street;
}

/// <summary>A saved state of everything on the plot.</summary>
public sealed class Variant
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public List<Item> Items { get; set; } = [];
    public string? Fence { get; set; }
}

/// <summary>A property with everything on and around it.</summary>
public sealed class Garden : IJsonOnDeserialized
{
    public const int MaxVariants = 20;
    public const int MaxItems = 2000;
    public const int MaxCorners = 500;
    public const int MaxFavorites = 500;

    /// <summary>Counts the saves, so that nobody overwrites a change made elsewhere.</summary>
    public int Revision { get; set; }

    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";

    /// <summary>Where the local coordinates start.</summary>
    public GeoPoint Origin { get; set; }

    public List<Point> Boundary { get; set; } = [];
    public List<Item> Items { get; set; } = [];

    /// <summary>Which <see cref="Catalog.Fence"/> surrounds the plot.</summary>
    public string Fence { get; set; } = "rail";

    public List<Variant> Variants { get; set; } = [];

    /// <summary>Ids of the species the user places often; the palette shows them first.</summary>
    public List<string> Favorites { get; set; } = [];

    /// <summary>The variant that shows the garden "before".</summary>
    public Guid? BeforeId { get; set; }

    /// <summary>Only read from gardens saved before there were variants.</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public List<Item>? Current { get; set; }

    [JsonIgnore] public Variant? BeforeVariant => Variants.FirstOrDefault(v => v.Id == BeforeId);

    /// <summary>What "before" shows: the chosen variant within today's surroundings.</summary>
    [JsonIgnore] public IReadOnlyList<Item> Before => [.. Items.Where(i => i.IsSurrounding), .. BeforeVariant?.Items ?? []];

    /// <summary>Keeps the plan under a name, replacing a variant of that name. The first one becomes "before".</summary>
    public Variant SaveVariant(string name)
    {
        name = name.Trim();
        var variant = Variants.FirstOrDefault(v => v.Name == name);
        if (variant is null) Variants.Add(variant = new() { Name = name });
        variant.Items = [.. Items.Where(i => !i.IsSurrounding).Select(i => i.Copy())];
        variant.Fence = Fence;
        BeforeId ??= variant.Id;
        return variant;
    }

    public void LoadVariant(Guid id)
    {
        if (Variants.FirstOrDefault(v => v.Id == id) is not { } variant) return;
        Items = [.. Items.Where(i => i.IsSurrounding), .. variant.Items.Select(i => i.Copy())];
        Fence = variant.Fence ?? Fence;
    }

    public void ToggleFavorite(string speciesId)
    {
        if (!Favorites.Remove(speciesId)) Favorites.Add(speciesId);
    }

    public void DeleteVariant(Guid id)
    {
        Variants.RemoveAll(v => v.Id == id);
        if (BeforeId == id) BeforeId = null;
    }

    void IJsonOnDeserialized.OnDeserialized()
    {
        if (Current is not { } items) return;
        var variant = new Variant { Name = "Ist-Stand", Items = items };
        Variants.Add(variant);
        (BeforeId, Current) = (variant.Id, null);
    }

    [JsonIgnore] public double SquareMetres => Polygon.Area(Boundary);

    public void Validate()
    {
        if (string.IsNullOrWhiteSpace(Name) || Name.Length > 200) throw new DomainException("Der Garten braucht einen Namen.");
        if (Boundary.Count is < 3 or > MaxCorners) throw new DomainException("Das Grundstück braucht mindestens drei Ecken.");
        if (Catalog.Fence.All.All(f => f.Id != Fence)) throw new DomainException("Diese Zaunart gibt es nicht.");
        if (Favorites.Count > MaxFavorites) throw new DomainException($"Höchstens {MaxFavorites} Favoriten sind möglich.");
        if (Variants.Count > MaxVariants) throw new DomainException($"Höchstens {MaxVariants} Varianten sind möglich.");
        if (Variants.Any(v => string.IsNullOrWhiteSpace(v.Name) || v.Name.Length > 60))
            throw new DomainException("Jede Variante braucht einen Namen mit höchstens 60 Zeichen.");
        if (Items.Count > MaxItems || Variants.Any(v => v.Items.Count > MaxItems)) throw new DomainException("Zu viele Objekte in einem Garten.");
        foreach (var item in Items.Concat(Variants.SelectMany(v => v.Items)))
            if (item.IsSpot ? item.Points.Count != 1 : item.Points.Count is < 3 or > MaxCorners)
                throw new DomainException($"{item.Name} hat eine ungültige Form.");
        foreach (var item in Items.Concat(Variants.SelectMany(v => v.Items)))
            if (item.Openings is { } openings && (openings.Count > Facade.MaxOpenings || openings.Any(o =>
                    Facade.Types.All(t => t.Id != o.Type) || !double.IsFinite(o.At + o.Sill + o.Width + o.Height))))
                throw new DomainException($"{item.Name} hat ungültige Fenster oder Türen.");
        foreach (var item in Items)
            if (item.Care is { } care && (care.Count > CareTask.MaxPerItem || care.Any(t =>
                    t.Month is < 1 or > 12 || t.Day is < 1 or > CareTask.MaxDay || t.Note?.Length > 100)))
                throw new DomainException($"{item.Name} hat eine ungültige Pflegeaufgabe.");
    }

    /// <summary>Puts things into one group, under a new name unless one is given.</summary>
    public string GroupItems(IReadOnlyCollection<Guid> ids, string? name = null)
    {
        name = name?.Trim() is { Length: > 0 } given ? given[..Math.Min(given.Length, 60)]
            : Enumerable.Range(1, MaxItems).Select(i => $"Gruppe {i}").First(n => Items.All(i => i.Group != n));
        foreach (var item in Chosen(ids)) item.Group = name;
        return name;
    }

    public void Ungroup(IReadOnlyCollection<Guid> ids)
    {
        foreach (var item in Chosen(ids)) item.Group = null;
    }

    public void Move(IReadOnlyCollection<Guid> ids, double east, double north)
    {
        foreach (var item in Chosen(ids))
            item.Points = [.. item.Points.Select(p => new Point(Math.Round(p.X + east, 2), Math.Round(p.Y + north, 2)))];
    }

    /// <summary>Gates close to the boundary move onto it and turn along that side.</summary>
    public void SnapGates()
    {
        foreach (var gate in Items.Where(i => i.Kind == ItemKind.Object && Furnishing.Find(i.Type)?.Gate == true))
        {
            var at = gate.Points[0];
            var best = double.MaxValue;
            for (var i = 0; i < Boundary.Count; i++)
            {
                var (a, b) = (Boundary[i], Boundary[(i + 1) % Boundary.Count]);
                var (dx, dy) = (b.X - a.X, b.Y - a.Y);
                var length = Math.Sqrt(dx * dx + dy * dy);
                if (length < gate.Size) continue;
                // metres along the side, keeping the whole gate on it
                var along = Math.Clamp(((at.X - a.X) * dx + (at.Y - a.Y) * dy) / length, gate.Size / 2, length - gate.Size / 2);
                var on = new Point(Math.Round(a.X + dx * along / length, 2), Math.Round(a.Y + dy * along / length, 2));
                var distance = Math.Sqrt((on.X - at.X) * (on.X - at.X) + (on.Y - at.Y) * (on.Y - at.Y));
                if (distance >= Math.Min(best, 2)) continue;
                best = distance;
                gate.Points = [on];
                gate.Rotation = Math.Round((Math.Atan2(dy, dx) * 180 / Math.PI + 360) % 360, 1);
            }
        }
    }

    private IEnumerable<Item> Chosen(IReadOnlyCollection<Guid> ids) => Items.Where(i => ids.Contains(i.Id) && !i.IsSurrounding);

    public void ReplaceSurroundings(IEnumerable<Item> surroundings)
    {
        Items.RemoveAll(i => i.IsSurrounding);
        Items.AddRange(surroundings.Where(i => i.IsSurrounding));
    }
}
