using System.Globalization;
using System.Net;
using System.Text.RegularExpressions;
using FourSeasons.Application.Ports;
using FourSeasons.Domain.Plants;

namespace FourSeasons.Adapters.Mauk;

/// <summary>Reads a plant out of the German text of an article page.</summary>
internal static partial class MaukPage
{
    private static readonly string[] Months =
        ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

    // the first match wins, so compound words come before their parts
    private static readonly (string Word, string Hex)[] Colours =
    [
        ("blauviolett", "#6a55c2"), ("rotviolett", "#a03a8c"), ("orange-rot", "#e8582c"), ("orangerot", "#e8582c"),
        ("orangegelb", "#ffb01f"), ("gelborange", "#ffb01f"), ("karminrot", "#b71c48"), ("purpur", "#9c2f7c"),
        ("violett", "#8a54c4"), ("lila", "#a678cf"), ("flieder", "#b99ad8"), ("lavendel", "#8f82d0"),
        ("pink", "#e8559a"), ("rosa", "#f08cb4"), ("magenta", "#c8297f"), ("orange", "#ff8c1a"),
        ("apricot", "#f7a96b"), ("lachs", "#f4907a"), ("creme", "#f5efcf"), ("gelb", "#ffd91a"),
        ("weiß", "#ffffff"), ("blau", "#5b7fd9"), ("rot", "#d62b35"), ("braun", "#8a5230"),
    ];

    private static readonly (string Genus, BloomShape Shape)[] Blooms =
    [
        ("Tulipa", BloomShape.Tulip), ("Crocus", BloomShape.Tulip), ("Colchicum", BloomShape.Tulip),
        ("Narcissus", BloomShape.Trumpet), ("Lilium", BloomShape.Trumpet), ("Hemerocallis", BloomShape.Trumpet),
        ("Petunia", BloomShape.Trumpet), ("Allium", BloomShape.Ball), ("Echinops", BloomShape.Ball),
        ("Galanthus", BloomShape.Bell), ("Campanula", BloomShape.Bell), ("Fritillaria", BloomShape.Bell),
        ("Convallaria", BloomShape.Bell), ("Digitalis", BloomShape.Bell), ("Lavandula", BloomShape.Spike),
        ("Salvia", BloomShape.Spike), ("Veronica", BloomShape.Spike), ("Agastache", BloomShape.Spike),
        ("Liatris", BloomShape.Spike), ("Lupinus", BloomShape.Spike), ("Delphinium", BloomShape.Spike),
        ("Hyacinthus", BloomShape.Spike), ("Muscari", BloomShape.Spike), ("Astilbe", BloomShape.Plume),
        ("Aster", BloomShape.Daisy), ("Symphyotrichum", BloomShape.Daisy), ("Echinacea", BloomShape.Daisy),
        ("Rudbeckia", BloomShape.Daisy), ("Helianthus", BloomShape.Daisy), ("Leucanthemum", BloomShape.Daisy),
        ("Gerbera", BloomShape.Daisy), ("Osteospermum", BloomShape.Daisy), ("Bellis", BloomShape.Daisy),
        ("Coreopsis", BloomShape.Daisy), ("Cosmos", BloomShape.Daisy), ("Dahlia", BloomShape.Rose),
        ("Paeonia", BloomShape.Rose), ("Ranunculus", BloomShape.Rose), ("Phlox", BloomShape.Cluster),
        ("Sedum", BloomShape.Cluster), ("Verbena", BloomShape.Cluster), ("Achillea", BloomShape.Cluster),
        ("Geranium", BloomShape.Anemone), ("Anemone", BloomShape.Anemone), ("Helleborus", BloomShape.Anemone),
        ("Primula", BloomShape.Anemone), ("Viola", BloomShape.Anemone),
    ];

    public static Species? Read(string page, PlantListing listing)
    {
        var title = Title().Match(page);
        var start = page.IndexOf("id=\"description\"", StringComparison.Ordinal);
        if (!title.Success || start < 0) return null;

        var name = Plain(title.Groups[1].Value);
        var latin = Plain(title.Groups[2].Value) is { Length: > 0 } second ? second : name;
        var body = page[start..];
        var sections = Section().Matches(body)
            .DistinctBy(m => m.Groups[1].Value)
            .ToDictionary(m => Plain(m.Groups[1].Value), m => Plain(m.Groups[2].Value));
        var pictos = Picto().Matches(body).Select(m => (Name: Plain(m.Groups[1].Value), Value: Plain(m.Groups[2].Value))).ToList();
        var intro = Plain(Paragraph().Match(body).Groups[1].Value);
        var growth = sections.GetValueOrDefault("Wuchs") ?? intro;

        var bloom = BloomMonths(sections.GetValueOrDefault("Blüte") ?? "", intro);
        var height = Metres(Height().Match(growth)) ?? 0.3;
        var width = Metres(Width().Match(growth)) ?? 0.3;
        var bulb = listing.Bulb || sections.GetValueOrDefault("Pflanzzeit")?.Contains("Zwiebeln", StringComparison.Ordinal) == true;
        var cover = !bulb && (height <= 0.3 && sections.GetValueOrDefault("Verwendungen")?.Contains("Bodendecker", StringComparison.Ordinal) == true
            || height <= 0.4 && Creeping().IsMatch(growth));
        // vegetables and foliage plants are not what this catalogue is for
        if (bloom.Length == 0 && !cover) return null;

        var shape = cover ? PlantShape.GroundCover : bulb ? PlantShape.Bulb : PlantShape.Perennial;
        var image = Image().Match(page);
        var dimensions = Dimensions().Match(growth);
        return new Species(listing.Key, name, latin, shape,
            Math.Clamp(width, 0.1, 3), Math.Clamp(height, 0.05, 3), bloom, Colour(intro) ?? "#c9b458",
            Evergreen: intro.Contains("immergrün") || intro.Contains("wintergrün"),
            Flower: Blooms.FirstOrDefault(b => latin.StartsWith(b.Genus + " ", StringComparison.Ordinal)) is { Genus: not null } known
                ? known.Shape : BloomShape.Blossom,
            Info: new PlantInfo(
                "https://www.mauk-gartenwelt.de/" + listing.Key,
                image.Success ? MaukShop.Address + image.Groups[1].Value : null,
                [.. pictos.Where(p => p.Name == "Standort").Select(p => p.Value).Distinct()],
                string.Join(", ", pictos.Where(p => p.Name == "Wasser").Select(p => p.Value).Distinct()) is { Length: > 0 } water ? water : null,
                sections.GetValueOrDefault("Pflanzzeit"),
                sections.GetValueOrDefault("Boden"),
                dimensions.Success ? dimensions.Value : null,
                pictos.Any(p => p.Name == "Frosthart"),
                intro.Length > 0 ? intro : null,
                EasyCare: page.Contains("<li>pflegeleicht", StringComparison.Ordinal),
                Lifecycle: intro.Contains("einjährig") ? "annual" : intro.Contains("zweijährig") ? "biennial" : "perennial"));
    }

    /// <summary>"Von Juli bis Oktober" gives the months in between, also across the new year.</summary>
    private static int[] BloomMonths(string section, string intro)
    {
        var month = string.Join('|', Months);
        var range = Regex.Match(section, $@"(?:Von|Ab) ({month})(?: bis (?:in den )?({month}))?");
        if (!range.Success) range = Regex.Match(section, $@"\b(?:Im|im) ({month})()");
        if (!range.Success) range = Regex.Match(intro, $@"ab ({month})()");
        if (!range.Success) return [];
        var from = Array.IndexOf(Months, range.Groups[1].Value);
        var to = range.Groups[2].Length > 0 ? Array.IndexOf(Months, range.Groups[2].Value) : from;
        return [.. Enumerable.Range(0, (to - from + 12) % 12 + 1).Select(i => (from + i) % 12 + 1)];
    }

    private static string? Colour(string intro)
    {
        // "sommergrün" describes the leaves
        var words = Foliage().Replace(Flowers().Match(intro).Value, "");
        return Colours.Select(c => (At: words.IndexOf(c.Word, StringComparison.OrdinalIgnoreCase), c.Hex))
            .Where(c => c.At >= 0).OrderBy(c => c.At).Select(c => c.Hex).FirstOrDefault();
    }

    /// <summary>The upper value of "60 cm bis 70 cm".</summary>
    private static double? Metres(Match match) =>
        match.Success && double.TryParse(match.Groups[1].Value.Replace(',', '.'), CultureInfo.InvariantCulture, out var value)
            ? match.Groups[2].Value == "cm" ? value / 100 : value
            : null;

    private static string Plain(string html) =>
        Spaces().Replace(WebUtility.HtmlDecode(Tags().Replace(html, " ")), " ").Trim();

    [GeneratedRegex(@"<h1[^>]*>(.*?)</h1>\s*<h2[^>]*>(.*?)</h2>", RegexOptions.Singleline)]
    private static partial Regex Title();

    [GeneratedRegex(@"article-text-headline"">(.*?)</strong>(.*?)</div>", RegexOptions.Singleline)]
    private static partial Regex Section();

    [GeneratedRegex(@"<div class=""title"">(.*?)</div>\s*<div class=""subtitle"">(.*?)</div>", RegexOptions.Singleline)]
    private static partial Regex Picto();

    [GeneratedRegex(@"<div class=""margin-bottom-30"">\s*<p>(.*?)</p>", RegexOptions.Singleline)]
    private static partial Regex Paragraph();

    [GeneratedRegex(@"href=""/(content/files/[^""]+-684x500-[^""]+)""")]
    private static partial Regex Image();

    [GeneratedRegex(@"([\d,]+) (cm|m) hoch")]
    private static partial Regex Height();

    [GeneratedRegex(@"([\d,]+) (cm|m) breit")]
    private static partial Regex Width();

    [GeneratedRegex(@"[\d,]+ (?:cm|m)(?: bis [\d,]+ (?:cm|m))? hoch(?: und [\d,]+ (?:cm|m)(?: bis [\d,]+ (?:cm|m))? breit)?")]
    private static partial Regex Dimensions();

    [GeneratedRegex("kriechend|teppichbildend|mattenbildend|polsterbildend", RegexOptions.IgnoreCase)]
    private static partial Regex Creeping();

    [GeneratedRegex(@"[^.]*Blüte[^.]*\.")]
    private static partial Regex Flowers();

    [GeneratedRegex(@"\w*grün\w*", RegexOptions.IgnoreCase)]
    private static partial Regex Foliage();

    [GeneratedRegex("<[^>]+>")]
    private static partial Regex Tags();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();
}
