namespace FourSeasons.Domain.Catalog;

/// <summary>What the ground is covered with.</summary>
public sealed record Surface(string Id, string Name, string Color)
{
    public static readonly IReadOnlyList<Surface> All =
    [
        new("lawn", "Rasen", "#6fae3f"),
        new("meadow", "Blumenwiese", "#8fb04a"),
        new("gravel", "Kies", "#b9b4a8"),
        new("paving", "Pflastersteine", "#9d9a94"),
        new("slabs", "Steinplatten", "#c4bcae"),
        new("cobble", "Kopfsteinpflaster", "#80776c"),
        new("deck", "Holzdeck", "#a8743f"),
        new("mulch", "Rindenmulch", "#7a4a2c"),
        new("soil", "Erde", "#5e432f"),
        new("sand", "Sand", "#e0cc92"),
        new("water", "Teich", "#4f8fc0"),
    ];

    /// <summary>Lawn is what lies there anyway, so it is not offered.</summary>
    public static IEnumerable<Surface> Choosable => All.Where(s => s.Id != "lawn");

    public static Surface Find(string? id) => All.FirstOrDefault(s => s.Id == id) ?? All[0];
}

/// <summary>Furniture and structures; sizes in metres.</summary>
public sealed record Furnishing(string Id, string Name, double Width, double Depth, double Height, string Color,
    bool Round = false, bool Gate = false)
{
    public static readonly IReadOnlyList<Furnishing> All =
    [
        new("chair", "Stuhl", 0.6, 0.6, 0.9, "#8a5a32"),
        new("table", "Tisch", 1.6, 0.9, 0.75, "#8a5a32"),
        new("bench", "Bank", 1.6, 0.6, 0.9, "#8a5a32"),
        new("lounger", "Liege", 0.7, 1.9, 0.5, "#d9d2c3"),
        new("parasol", "Sonnenschirm", 2.5, 2.5, 2.3, "#d8563f", true),
        new("barbecue", "Grill", 1.1, 0.6, 1, "#2f2f33"),
        new("garden-house", "Gartenhaus", 3, 2.5, 2.4, "#a9825c"),
        new("greenhouse", "Gewächshaus", 3, 2, 2.2, "#bfe3ea"),
        new("fountain", "Brunnen", 1.4, 1.4, 1.1, "#a7a39a", true),
        new("raised-bed", "Hochbeet", 2, 0.8, 0.8, "#8b6a45"),
        new("compost", "Kompost", 1, 1, 1, "#5f4a32"),
        new("rain-barrel", "Regentonne", 0.7, 0.7, 1, "#3f6b45", true),
        new("sandbox", "Sandkasten", 1.5, 1.5, 0.3, "#e0cc92"),
        new("trampoline", "Trampolin", 3, 3, 0.9, "#2d3348", true),
        new("pool", "Pool", 3, 3, 0.8, "#4aa8e0", true),
        new("swing", "Schaukel", 2.4, 1.6, 2.2, "#7a6a55"),
        new("metal-gate", "Metalltor", 1.4, 0.15, 2.1, "#2f3338", Gate: true),
        new("wooden-door", "Holztür", 1.1, 0.15, 1.9, "#8a5a32", Gate: true),
        new("window-door", "Tür mit Fenster", 1.1, 0.15, 2, "#3f6b45", Gate: true),
        new("picket-gate", "Lattentür", 1.1, 0.12, 1.2, "#e9e4d8", Gate: true),
        new("double-gate", "Flügeltor", 2.8, 0.15, 1.6, "#2f3338", Gate: true),
    ];

    public static Furnishing? Find(string? id) => All.FirstOrDefault(f => f.Id == id);
}

/// <summary>Parts built onto the house, drawn as areas; <paramref name="Height"/> is the upper edge.</summary>
public sealed record Annex(string Id, string Name, double Elevation, double Height, string Color)
{
    public static readonly IReadOnlyList<Annex> All =
    [
        new("balcony", "Balkon", 2.7, 3.7, "#b0a69a"),
        new("veranda", "Veranda", 0, 2.6, "#a8743f"),
        new("overhang", "Überhang", 2.6, 5.5, "#e8ddc8"),
        new("conservatory", "Wintergarten", 0, 2.7, "#bfe3ea"),
    ];

    public static Annex? Find(string? id) => All.FirstOrDefault(a => a.Id == id);
}

/// <summary>What runs along the boundary of the plot.</summary>
public sealed record Fence(string Id, string Name)
{
    public static readonly IReadOnlyList<Fence> All =
    [
        new("rail", "Holzzaun"),
        new("boards", "Bretterzaun"),
        new("cross", "Jägerzaun"),
        new("metal", "Metallzaun"),
        new("none", "Kein Zaun"),
    ];
}
