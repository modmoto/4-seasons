namespace FourSeasons.Domain.Catalog;

/// <summary>What the ground is covered with.</summary>
public sealed record Surface(string Id, string Name, string Color)
{
    public static readonly IReadOnlyList<Surface> All =
    [
        new("lawn", "Lawn", "#6fae3f"),
        new("meadow", "Flower meadow", "#8fb04a"),
        new("gravel", "Gravel", "#b9b4a8"),
        new("paving", "Paving stones", "#9d9a94"),
        new("slabs", "Stone slabs", "#c4bcae"),
        new("cobble", "Cobblestones", "#80776c"),
        new("deck", "Wooden deck", "#a8743f"),
        new("mulch", "Bark mulch", "#7a4a2c"),
        new("soil", "Soil", "#5e432f"),
        new("sand", "Sand", "#e0cc92"),
        new("water", "Pond water", "#4f8fc0"),
    ];

    public static Surface Find(string? id) => All.FirstOrDefault(s => s.Id == id) ?? All[0];
}

/// <summary>Furniture and structures; sizes in metres.</summary>
public sealed record Furnishing(string Id, string Name, double Width, double Depth, double Height, string Color,
    bool Round = false)
{
    public static readonly IReadOnlyList<Furnishing> All =
    [
        new("chair", "Chair", 0.6, 0.6, 0.9, "#8a5a32"),
        new("table", "Table", 1.6, 0.9, 0.75, "#8a5a32"),
        new("bench", "Bench", 1.6, 0.6, 0.9, "#8a5a32"),
        new("lounger", "Lounger", 0.7, 1.9, 0.5, "#d9d2c3"),
        new("parasol", "Parasol", 2.5, 2.5, 2.3, "#d8563f", true),
        new("barbecue", "Barbecue", 1.1, 0.6, 1, "#2f2f33"),
        new("garden-house", "Garden house", 3, 2.5, 2.4, "#a9825c"),
        new("greenhouse", "Greenhouse", 3, 2, 2.2, "#bfe3ea"),
        new("fountain", "Fountain", 1.4, 1.4, 1.1, "#a7a39a", true),
        new("raised-bed", "Raised bed", 2, 0.8, 0.8, "#8b6a45"),
        new("compost", "Compost", 1, 1, 1, "#5f4a32"),
        new("rain-barrel", "Rain barrel", 0.7, 0.7, 1, "#3f6b45", true),
        new("sandbox", "Sandbox", 1.5, 1.5, 0.3, "#e0cc92"),
        new("trampoline", "Trampoline", 3, 3, 0.9, "#2d3348", true),
        new("pool", "Pool", 3, 3, 0.8, "#4aa8e0", true),
        new("swing", "Swing", 2.4, 1.6, 2.2, "#7a6a55"),
    ];

    public static Furnishing? Find(string? id) => All.FirstOrDefault(f => f.Id == id);
}
