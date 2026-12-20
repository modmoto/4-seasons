using System.Text.Json.Serialization;

namespace FourSeasons.Domain.Plants;

[JsonConverter(typeof(JsonStringEnumConverter<PlantShape>))]
public enum PlantShape { Tree, Conifer, Shrub, Perennial, Bulb, Grass, Climber, GroundCover }

public sealed record Species(string Id, string Name, string Latin, PlantShape Shape, double Size, double Height,
    int[] BloomMonths, string BloomColor, string LeafColor = "#5f8f3e", bool Evergreen = false)
{
    private const string Spring = "#8fbf4d";

    public static readonly IReadOnlyList<Species> All =
    [
        new("apple", "Apple tree", "Malus domestica", PlantShape.Tree, 4, 4, [4, 5], "#f7d9e3"),
        new("cherry", "Cherry tree", "Prunus avium", PlantShape.Tree, 5, 6, [4], "#ffffff"),
        new("plum", "Plum tree", "Prunus domestica", PlantShape.Tree, 4, 4.5, [4], "#f4f4ee"),
        new("magnolia", "Magnolia", "Magnolia × soulangeana", PlantShape.Tree, 3, 3.5, [3, 4], "#e9a8c8"),
        new("maple", "Japanese maple", "Acer palmatum", PlantShape.Tree, 2.5, 2.5, [], "#b33a3a", "#a5432f"),
        new("birch", "Birch", "Betula pendula", PlantShape.Tree, 4, 9, [], "#c9b458", "#7ba84a"),
        new("spruce", "Spruce", "Picea", PlantShape.Conifer, 3, 7, [], "#7a9a5a", "#2f5d3a", true),
        new("blue-spruce", "Blue spruce", "Picea pungens", PlantShape.Conifer, 3, 6, [], "#8fa9a6", "#7d9ea3", true),
        new("yew", "Yew", "Taxus baccata", PlantShape.Conifer, 1.5, 2.5, [], "#b33a3a", "#28492f", true),
        new("boxwood", "Boxwood", "Buxus", PlantShape.Shrub, 0.8, 0.8, [], "#d9d98a", "#3f6b35", true),
        new("hedge", "Cherry laurel", "Prunus laurocerasus", PlantShape.Shrub, 1.2, 1.8, [5], "#f3f0dc", "#376232", true),
        new("forsythia", "Forsythia", "Forsythia × intermedia", PlantShape.Shrub, 1.8, 2, [3, 4], "#ffd91a"),
        new("lilac", "Lilac", "Syringa vulgaris", PlantShape.Shrub, 2, 3, [5], "#b18ad6"),
        new("rhododendron", "Rhododendron", "Rhododendron", PlantShape.Shrub, 1.5, 1.5, [5, 6], "#d0549a", "#3b6b3a", true),
        new("hydrangea", "Hydrangea", "Hydrangea macrophylla", PlantShape.Shrub, 1.2, 1.2, [7, 8, 9], "#7fa3e0"),
        new("butterfly-bush", "Butterfly bush", "Buddleja davidii", PlantShape.Shrub, 1.8, 2.2, [7, 8, 9], "#8a54c4"),
        new("rose", "Rose", "Rosa", PlantShape.Shrub, 0.8, 1, [6, 7, 8, 9], "#d62b45"),
        new("currant", "Currant", "Ribes", PlantShape.Shrub, 1.2, 1.2, [4], "#d8d69a"),
        new("wisteria", "Wisteria", "Wisteria sinensis", PlantShape.Climber, 2, 3, [5, 6], "#9d86d9"),
        new("clematis", "Clematis", "Clematis", PlantShape.Climber, 1, 2.5, [5, 6, 7, 8], "#6a4fb3"),
        new("snowdrop", "Snowdrop", "Galanthus nivalis", PlantShape.Bulb, 0.3, 0.15, [2, 3], "#ffffff"),
        new("crocus", "Crocus", "Crocus", PlantShape.Bulb, 0.3, 0.15, [2, 3], "#8c5fd1"),
        new("daffodil", "Daffodil", "Narcissus", PlantShape.Bulb, 0.4, 0.4, [3, 4], "#ffe135"),
        new("tulip", "Tulip", "Tulipa", PlantShape.Bulb, 0.4, 0.45, [4, 5], "#e8453c"),
        new("allium", "Ornamental onion", "Allium", PlantShape.Bulb, 0.4, 0.8, [5, 6], "#a24fb8"),
        new("peony", "Peony", "Paeonia", PlantShape.Perennial, 0.8, 0.8, [5, 6], "#f08cb4"),
        new("lavender", "Lavender", "Lavandula angustifolia", PlantShape.Perennial, 0.6, 0.6, [6, 7, 8], "#8467c9", "#8aa08a", true),
        new("sage", "Sage", "Salvia", PlantShape.Perennial, 0.6, 0.5, [6, 7], "#6c6fd1", "#91a58b", true),
        new("thyme", "Thyme", "Thymus", PlantShape.Perennial, 0.4, 0.2, [6, 7], "#d9a3d6", "#6f8a5a", true),
        new("herbs", "Mixed herbs", "Herbae", PlantShape.Perennial, 0.5, 0.3, [6, 7, 8], "#e8e4c8", "#63a04a"),
        new("coneflower", "Coneflower", "Echinacea", PlantShape.Perennial, 0.6, 0.9, [7, 8, 9], "#d4548f"),
        new("sunflower", "Sunflower", "Helianthus annuus", PlantShape.Perennial, 0.6, 1.8, [7, 8, 9], "#ffc21a"),
        new("aster", "Aster", "Symphyotrichum", PlantShape.Perennial, 0.6, 0.8, [9, 10], "#8f7be0"),
        new("hellebore", "Christmas rose", "Helleborus niger", PlantShape.Perennial, 0.5, 0.3, [12, 1, 2], "#f4f6ea", "#3d6b3c", true),
        new("pear", "Pear tree", "Pyrus communis", PlantShape.Tree, 3.5, 5, [4], "#ffffff"),
        new("walnut", "Walnut", "Juglans regia", PlantShape.Tree, 7, 9, [], "#c9b458"),
        new("periwinkle", "Periwinkle", "Vinca minor", PlantShape.GroundCover, 0.6, 0.15, [4, 5], "#6f7fe0", "#2f5d3a", true),
        new("ivy", "Ivy", "Hedera helix", PlantShape.GroundCover, 0.8, 0.15, [], "#c9d98a", "#2e5530", true),
        new("phlox", "Creeping phlox", "Phlox subulata", PlantShape.GroundCover, 0.5, 0.12, [4, 5], "#e264b0", "#5f8a4a", true),
        new("bugle", "Carpet bugle", "Ajuga reptans", PlantShape.GroundCover, 0.4, 0.15, [5, 6], "#4f57b8", "#5a4a58", true),
        new("sedum", "Stonecrop", "Sedum", PlantShape.GroundCover, 0.4, 0.1, [6, 7, 8], "#f2d43a", "#8aa862", true),
        new("strawberry", "Strawberry", "Fragaria", PlantShape.GroundCover, 0.4, 0.2, [5, 6], "#ffffff"),
        new("primrose", "Primrose", "Primula", PlantShape.Perennial, 0.25, 0.15, [3, 4], "#ffe66b"),
        new("pansy", "Pansy", "Viola", PlantShape.Perennial, 0.25, 0.2, [3, 4, 5, 9, 10], "#7440b0"),
        new("forget-me-not", "Forget-me-not", "Myosotis", PlantShape.Perennial, 0.3, 0.25, [4, 5, 6], "#6fb3ff"),
        new("cranesbill", "Cranesbill", "Geranium", PlantShape.Perennial, 0.6, 0.4, [5, 6, 7, 8], "#9a6fd6"),
        new("daisy", "Daisy", "Leucanthemum", PlantShape.Perennial, 0.5, 0.6, [6, 7], "#ffffff"),
        new("marigold", "Marigold", "Calendula", PlantShape.Perennial, 0.3, 0.3, [6, 7, 8, 9, 10], "#ff9d1a"),
        new("dahlia", "Dahlia", "Dahlia", PlantShape.Perennial, 0.6, 1, [7, 8, 9, 10], "#e2503a"),
        new("grass", "Ornamental grass", "Miscanthus", PlantShape.Grass, 0.8, 1.4, [8, 9, 10], "#d9c9a0", "#8fae55"),
    ];

    public static Species? Find(string? id) => All.FirstOrDefault(s => s.Id == id);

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
