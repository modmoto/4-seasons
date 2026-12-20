namespace FourSeasons.Domain.Plants;

public enum HeightClass { Low, Medium, Tall }

public enum ColorFamily { White, Yellow, Orange, Red, Pink, Violet, Blue }

/// <summary>What a person looks for when browsing the plants; every empty criterion lets all pass.</summary>
public sealed class PlantFilter
{
    public const double LowUpTo = 0.4;
    public const double MediumUpTo = 1.0;

    public string Text { get; set; } = "";
    public HashSet<PlantShape> Shapes { get; } = [];
    public HashSet<string> Sun { get; } = [];
    public HashSet<string> Water { get; } = [];
    public HashSet<HeightClass> Heights { get; } = [];
    public HashSet<ColorFamily> Colors { get; } = [];

    /// <summary>The plant has to bloom in every one of these months.</summary>
    public HashSet<int> Months { get; } = [];

    public bool EasyCare { get; set; }
    public bool EvergreenOnly { get; set; }
    public bool CoverOnly { get; set; }
    public bool FavoritesOnly { get; set; }

    public bool IsEmpty => string.IsNullOrWhiteSpace(Text) && Shapes.Count == 0 && Water.Count == 0 && !EvergreenOnly && Sun.Count == 0 && Heights.Count == 0 && Colors.Count == 0
        && Months.Count == 0 && !EasyCare && !CoverOnly && !FavoritesOnly;

    public void Clear()
    {
        Text = "";
        Shapes.Clear();
        Sun.Clear();
        Water.Clear();
        EvergreenOnly = false;
        Heights.Clear();
        Colors.Clear();
        Months.Clear();
        (EasyCare, CoverOnly, FavoritesOnly) = (false, false, false);
    }

    /// <summary>Selects the months from one to the other, whichever comes first.</summary>
    public void SelectMonths(int from, int to)
    {
        Months.Clear();
        for (var m = Math.Min(from, to); m <= Math.Max(from, to); m++) Months.Add(m);
    }

    public static void Toggle<T>(HashSet<T> set, T value)
    {
        if (!set.Remove(value)) set.Add(value);
    }

    public bool Matches(Species species, IReadOnlyCollection<string> favorites) =>
        (string.IsNullOrWhiteSpace(Text)
            || species.Name.Contains(Text.Trim(), StringComparison.OrdinalIgnoreCase)
            || species.Latin.Contains(Text.Trim(), StringComparison.OrdinalIgnoreCase))
        && (Shapes.Count == 0 || Shapes.Contains(species.Shape))
        && (Sun.Count == 0 || species.Info?.Sun.Any(Sun.Contains) == true)
        && (Water.Count == 0 || species.Info?.Water?.Split(", ").Any(Water.Contains) == true)
        && (!EvergreenOnly || species.Evergreen)
        && (Heights.Count == 0 || Heights.Contains(HeightOf(species)))
        && (Colors.Count == 0 || species.BloomMonths.Length > 0 && Colors.Contains(FamilyOf(species.BloomColor)))
        && Months.All(species.BloomMonths.Contains)
        && (!EasyCare || species.Info?.EasyCare == true)
        && (!CoverOnly || species.Shape == PlantShape.GroundCover)
        && (!FavoritesOnly || favorites.Contains(species.Id));

    /// <summary>Favorites first, then by name.</summary>
    public List<Species> Apply(IEnumerable<Species> plants, IReadOnlyCollection<string> favorites) =>
        [.. plants.Where(s => Matches(s, favorites))
            .OrderBy(s => favorites.Contains(s.Id) ? 0 : 1)
            .ThenBy(s => s.Name, StringComparer.CurrentCulture)];

    public static HeightClass HeightOf(Species species) =>
        species.Height <= LowUpTo ? HeightClass.Low : species.Height <= MediumUpTo ? HeightClass.Medium : HeightClass.Tall;

    /// <summary>The colour family of a "#rrggbb" bloom colour.</summary>
    public static ColorFamily FamilyOf(string hex)
    {
        var r = Convert.ToInt32(hex[1..3], 16) / 255.0;
        var g = Convert.ToInt32(hex[3..5], 16) / 255.0;
        var b = Convert.ToInt32(hex[5..7], 16) / 255.0;
        var (max, min) = (Math.Max(r, Math.Max(g, b)), Math.Min(r, Math.Min(g, b)));
        var delta = max - min;
        if (delta < 0.12 && max > 0.75) return ColorFamily.White;
        if (delta < 0.04) return ColorFamily.White;
        var hue = max == r ? 60 * (((g - b) / delta + 6) % 6) : max == g ? 60 * ((b - r) / delta + 2) : 60 * ((r - g) / delta + 4);
        var lightness = (max + min) / 2;
        if (lightness > 0.88) return ColorFamily.White;
        return hue switch
        {
            < 15 or >= 345 => lightness > 0.7 ? ColorFamily.Pink : ColorFamily.Red,
            < 40 => ColorFamily.Orange,
            < 70 => ColorFamily.Yellow,
            < 200 => ColorFamily.Yellow,
            < 260 => ColorFamily.Blue,
            < 290 => ColorFamily.Violet,
            _ => lightness > 0.65 ? ColorFamily.Pink : ColorFamily.Violet,
        };
    }
}
