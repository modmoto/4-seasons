using System.Text.Json.Serialization;

namespace FourSeasons.Domain.Plants;

[JsonConverter(typeof(JsonStringEnumConverter<PlantShape>))]
public enum PlantShape { Tree, Conifer, Shrub, Perennial, Bulb, Grass, Climber, GroundCover }

/// <summary>How a single bloom or flower head is built.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<BloomShape>))]
public enum BloomShape { Daisy, Tulip, Trumpet, Rose, Anemone, Cluster, Spike, Bell, Ball, Star, Blossom, Plume }

public sealed record Species(string Id, string Name, string Latin, PlantShape Shape, double Size, double Height,
    int[] BloomMonths, string BloomColor, string LeafColor = "#5f8f3e", bool Evergreen = false, BloomShape? Flower = null,
    PlantInfo? Info = null)
{
    private const string Spring = "#8fbf4d";

    public static readonly IReadOnlyList<Species> BuiltIn =
    [
        new("tree", "Baum", "unbestimmt", PlantShape.Tree, 4, 5, [], "#c9b458", "#4f7d35"),
        new("shrub", "Strauch", "unbestimmt", PlantShape.Shrub, 1.5, 1.5, [], "#c9b458", "#4a7336"),
        new("perennial", "Staude", "unbestimmt", PlantShape.Perennial, 0.5, 0.6, [], "#c9b458"),
        new("bulb", "Zwiebelblume", "unbestimmt", PlantShape.Bulb, 0.2, 0.3, [], "#c9b458"),
        new("conifer", "Nadelbaum", "unbestimmt", PlantShape.Conifer, 2, 4, [], "#7a9a5a", "#2f5d3a", true),
        new("climber", "Kletterpflanze", "unbestimmt", PlantShape.Climber, 1, 2.5, [], "#c9b458"),
        new("ground-cover", "Bodendecker", "unbestimmt", PlantShape.GroundCover, 0.6, 0.15, [], "#c9b458"),
        new("apple", "Apfelbaum", "Malus domestica", PlantShape.Tree, 4, 4, [4, 5], "#f7d9e3", Flower: BloomShape.Blossom),
        new("cherry", "Kirschbaum", "Prunus avium", PlantShape.Tree, 5, 6, [4], "#ffffff", Flower: BloomShape.Blossom),
        new("plum", "Pflaumenbaum", "Prunus domestica", PlantShape.Tree, 4, 4.5, [4], "#f4f4ee", Flower: BloomShape.Blossom),
        new("magnolia", "Magnolie", "Magnolia × soulangeana", PlantShape.Tree, 3, 3.5, [3, 4], "#e9a8c8", Flower: BloomShape.Tulip),
        new("maple", "Fächerahorn", "Acer palmatum", PlantShape.Tree, 2.5, 2.5, [], "#b33a3a", "#a5432f"),
        new("birch", "Birke", "Betula pendula", PlantShape.Tree, 4, 9, [], "#c9b458", "#7ba84a"),
        new("spruce", "Fichte", "Picea", PlantShape.Conifer, 3, 7, [], "#7a9a5a", "#2f5d3a", true),
        new("blue-spruce", "Blaufichte", "Picea pungens", PlantShape.Conifer, 3, 6, [], "#8fa9a6", "#7d9ea3", true),
        new("yew", "Eibe", "Taxus baccata", PlantShape.Conifer, 1.5, 2.5, [], "#b33a3a", "#28492f", true),
        new("boxwood", "Buchsbaum", "Buxus", PlantShape.Shrub, 0.8, 0.8, [], "#d9d98a", "#3f6b35", true),
        new("hedge", "Kirschlorbeer", "Prunus laurocerasus", PlantShape.Shrub, 1.2, 1.8, [5], "#f3f0dc", "#376232", true, Flower: BloomShape.Spike),
        new("forsythia", "Forsythie", "Forsythia × intermedia", PlantShape.Shrub, 1.8, 2, [3, 4], "#ffd91a", Flower: BloomShape.Star),
        new("lilac", "Flieder", "Syringa vulgaris", PlantShape.Shrub, 2, 3, [5], "#b18ad6", Flower: BloomShape.Spike),
        new("rhododendron", "Rhododendron", "Rhododendron", PlantShape.Shrub, 1.5, 1.5, [5, 6], "#d0549a", "#3b6b3a", true, Flower: BloomShape.Cluster),
        new("hydrangea", "Hortensie", "Hydrangea macrophylla", PlantShape.Shrub, 1.2, 1.2, [7, 8, 9], "#7fa3e0", Flower: BloomShape.Cluster),
        new("butterfly-bush", "Schmetterlingsflieder", "Buddleja davidii", PlantShape.Shrub, 1.8, 2.2, [7, 8, 9], "#8a54c4", Flower: BloomShape.Spike),
        new("rose", "Rose", "Rosa", PlantShape.Shrub, 0.8, 1, [6, 7, 8, 9], "#d62b45", Flower: BloomShape.Rose),
        new("currant", "Johannisbeere", "Ribes", PlantShape.Shrub, 1.2, 1.2, [4], "#d8d69a", Flower: BloomShape.Blossom),
        new("wisteria", "Blauregen", "Wisteria sinensis", PlantShape.Climber, 2, 3, [5, 6], "#9d86d9", Flower: BloomShape.Spike),
        new("clematis", "Waldrebe", "Clematis", PlantShape.Climber, 1, 2.5, [5, 6, 7, 8], "#6a4fb3", Flower: BloomShape.Anemone),
        new("snowdrop", "Schneeglöckchen", "Galanthus nivalis", PlantShape.Bulb, 0.3, 0.15, [2, 3], "#ffffff", Flower: BloomShape.Bell),
        new("crocus", "Krokus", "Crocus", PlantShape.Bulb, 0.3, 0.15, [2, 3], "#8c5fd1", Flower: BloomShape.Tulip),
        new("daffodil", "Narzisse", "Narcissus", PlantShape.Bulb, 0.4, 0.4, [3, 4], "#ffe135", Flower: BloomShape.Trumpet),
        new("tulip", "Tulpe", "Tulipa", PlantShape.Bulb, 0.4, 0.45, [4, 5], "#e8453c", Flower: BloomShape.Tulip),
        new("allium", "Zierlauch", "Allium", PlantShape.Bulb, 0.4, 0.8, [5, 6], "#a24fb8", Flower: BloomShape.Ball),
        new("peony", "Pfingstrose", "Paeonia", PlantShape.Perennial, 0.8, 0.8, [5, 6], "#f08cb4", Flower: BloomShape.Rose),
        new("lavender", "Lavendel", "Lavandula angustifolia", PlantShape.Perennial, 0.6, 0.6, [6, 7, 8], "#8467c9", "#8aa08a", true, Flower: BloomShape.Spike),
        new("sage", "Salbei", "Salvia", PlantShape.Perennial, 0.6, 0.5, [6, 7], "#6c6fd1", "#91a58b", true, Flower: BloomShape.Spike),
        new("thyme", "Thymian", "Thymus", PlantShape.Perennial, 0.4, 0.2, [6, 7], "#d9a3d6", "#6f8a5a", true, Flower: BloomShape.Cluster),
        new("herbs", "Kräutermischung", "Herbae", PlantShape.Perennial, 0.5, 0.3, [6, 7, 8], "#e8e4c8", "#63a04a", Flower: BloomShape.Cluster),
        new("coneflower", "Sonnenhut", "Echinacea", PlantShape.Perennial, 0.6, 0.9, [7, 8, 9], "#d4548f", Flower: BloomShape.Daisy),
        new("sunflower", "Sonnenblume", "Helianthus annuus", PlantShape.Perennial, 0.6, 1.8, [7, 8, 9], "#ffc21a", Flower: BloomShape.Daisy),
        new("aster", "Aster", "Symphyotrichum", PlantShape.Perennial, 0.6, 0.8, [9, 10], "#8f7be0", Flower: BloomShape.Daisy),
        new("hellebore", "Christrose", "Helleborus niger", PlantShape.Perennial, 0.5, 0.3, [12, 1, 2], "#f4f6ea", "#3d6b3c", true, Flower: BloomShape.Anemone),
        new("pear", "Birnbaum", "Pyrus communis", PlantShape.Tree, 3.5, 5, [4], "#ffffff", Flower: BloomShape.Blossom),
        new("walnut", "Walnuss", "Juglans regia", PlantShape.Tree, 7, 9, [], "#c9b458"),
        new("periwinkle", "Immergrün", "Vinca minor", PlantShape.GroundCover, 0.6, 0.15, [4, 5], "#6f7fe0", "#2f5d3a", true, Flower: BloomShape.Star),
        new("ivy", "Efeu", "Hedera helix", PlantShape.GroundCover, 0.8, 0.15, [], "#c9d98a", "#2e5530", true),
        new("phlox", "Polsterphlox", "Phlox subulata", PlantShape.GroundCover, 0.5, 0.12, [4, 5], "#e264b0", "#5f8a4a", true, Flower: BloomShape.Star),
        new("bugle", "Günsel", "Ajuga reptans", PlantShape.GroundCover, 0.4, 0.15, [5, 6], "#4f57b8", "#5a4a58", true, Flower: BloomShape.Spike),
        new("sedum", "Fetthenne", "Sedum", PlantShape.GroundCover, 0.4, 0.1, [6, 7, 8], "#f2d43a", "#8aa862", true, Flower: BloomShape.Star),
        new("strawberry", "Erdbeere", "Fragaria", PlantShape.GroundCover, 0.4, 0.2, [5, 6], "#ffffff", Flower: BloomShape.Star),
        new("primrose", "Primel", "Primula", PlantShape.Perennial, 0.25, 0.15, [3, 4], "#ffe66b", Flower: BloomShape.Anemone),
        new("pansy", "Stiefmütterchen", "Viola", PlantShape.Perennial, 0.25, 0.2, [3, 4, 5, 9, 10], "#7440b0", Flower: BloomShape.Anemone),
        new("forget-me-not", "Vergissmeinnicht", "Myosotis", PlantShape.Perennial, 0.3, 0.25, [4, 5, 6], "#6fb3ff", Flower: BloomShape.Cluster),
        new("cranesbill", "Storchschnabel", "Geranium", PlantShape.Perennial, 0.6, 0.4, [5, 6, 7, 8], "#9a6fd6", Flower: BloomShape.Anemone),
        new("daisy", "Margerite", "Leucanthemum", PlantShape.Perennial, 0.5, 0.6, [6, 7], "#ffffff", Flower: BloomShape.Daisy),
        new("marigold", "Ringelblume", "Calendula", PlantShape.Perennial, 0.3, 0.3, [6, 7, 8, 9, 10], "#ff9d1a", Flower: BloomShape.Daisy),
        new("dahlia", "Dahlie", "Dahlia", PlantShape.Perennial, 0.6, 1, [7, 8, 9, 10], "#e2503a", Flower: BloomShape.Rose),
        new("grass", "Ziergras", "Miscanthus", PlantShape.Grass, 0.8, 1.4, [8, 9, 10], "#d9c9a0", "#8fae55", Flower: BloomShape.Plume),
    ];

    private static Catalogue _catalogue = new(BuiltIn);

    /// <summary>The built-in species plus the imported ones.</summary>
    public static IReadOnlyList<Species> All => _catalogue.All;

    public static Species? Find(string? id) => id is null ? null : _catalogue.ById.GetValueOrDefault(id);

    /// <summary>Replaces the imported species. Gardens keep referring to them by id.</summary>
    public static void Import(IEnumerable<Species> plants) =>
        _catalogue = new([.. BuiltIn, .. plants.OrderBy(p => p.Name, StringComparer.Ordinal)]);

    /// <summary>The first word of the Latin name; the plants of one genus belong together.</summary>
    public string Genus => Latin.Split(' ', 2)[0];

    public string HornbachSearch =>
        "https://www.hornbach.de/s/" + Uri.EscapeDataString(Latin is "" or "unbestimmt" ? Name : Latin);

    /// <summary>Whether an imported plant fits the search of the palette; null means any.</summary>
    public bool Matches(string? text, string? sun, int? month) =>
        (string.IsNullOrWhiteSpace(text)
            || Name.Contains(text.Trim(), StringComparison.OrdinalIgnoreCase)
            || Latin.Contains(text.Trim(), StringComparison.OrdinalIgnoreCase))
        && (string.IsNullOrEmpty(sun) || Info?.Sun.Contains(sun) == true)
        && (month is not { } m || BloomMonths.Contains(m));

    private sealed class Catalogue(IReadOnlyList<Species> all)
    {
        public IReadOnlyList<Species> All { get; } = all;
        public Dictionary<string, Species> ById { get; } = all.DistinctBy(s => s.Id).ToDictionary(s => s.Id);
    }

    /// <summary>What the plant looks like in a month (1–12) in Central Europe.</summary>
    public PlantLook In(int month, IReadOnlyList<int>? ownBloom = null, string? ownColor = null)
    {
        IReadOnlyList<int> bloom = ownBloom ?? BloomMonths;
        var blooming = bloom.Contains(month);
        var color = blooming ? ownColor ?? BloomColor : null;

        // bulbs only show around their flowering
        if (Shape == PlantShape.Bulb)
            return blooming || bloom.Contains(month % 12 + 1) || bloom.Contains((month + 10) % 12 + 1)
                ? new(LeafColor, color)
                : new(null, null, Hidden: true);

        if (Evergreen) return new(LeafColor, color);

        return month switch
        {
            12 or 1 or 2 => new(null, color),
            3 => new(Shape is PlantShape.Perennial or PlantShape.Grass or PlantShape.GroundCover ? Spring : null, color),
            4 => new(Spring, color),
            10 => new("#c98a2e", color),
            11 => new(Shape is PlantShape.Grass ? "#c4a969" : null, color),
            _ => new(LeafColor, color),
        };
    }
}

/// <summary>Leaf colour (null: bare) and bloom colour (null: not flowering) of one month.</summary>
public sealed record PlantLook(string? Leaf, string? Bloom, bool Hidden = false);

/// <summary>What a shop tells about a plant. <paramref name="Offered"/> is false once the shop dropped it.</summary>
public sealed record PlantInfo(string Url, string? Image, IReadOnlyList<string> Sun, string? Water = null,
    string? PlantingTime = null, string? Soil = null, string? Dimensions = null, bool Hardy = false,
    string? Description = null, bool Offered = true, bool EasyCare = false, string? Lifecycle = null)
{
    [JsonIgnore]
    public string? LifecycleName => Lifecycle switch { "annual" => "einjährig", "biennial" => "zweijährig", "perennial" => "mehrjährig", _ => null };

    [JsonIgnore]
    public string CareName => EasyCare ? "pflegeleicht" : "normal";
}
