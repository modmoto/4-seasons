using System.Globalization;
using System.Net;
using System.Text.RegularExpressions;
using FourSeasons.Application.Ports;
using FourSeasons.Domain.Plants;

namespace FourSeasons.Adapters.Mauk;

/// <summary>Reads a plant out of the German text of an article page.</summary>
internal static partial class MaukPage
{
    public const int Version = 3;

    public const string Climber = "climber", Herb = "herb", Grass = "grass", Rose = "rose", Woody = "woody",
        Conifer = "conifer", Fern = "fern", Bulb = "bulb", Flower = "flower";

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

    private static readonly (string Word, string Hex)[] Leaves =
    [
        ("blau-grün", "#6f9a9c"), ("grau-grün", "#8aa08a"), ("silber", "#a9b8b0"), ("blaugrün", "#6f9a9c"),
        ("gelbgrün", "#a8c24a"), ("gelb-grün", "#a8c24a"), ("dunkelgrün", "#2f5d3a"), ("smaragdgrün", "#2f7d50"),
        ("hellgrün", "#8fbf4d"), ("mittelgrün", "#5f8f3e"), ("olivgrün", "#6b7a3a"), ("rot", "#a5432f"), ("purpur", "#7a3a5a"),
    ];

    private static readonly (string Genus, BloomShape Shape)[] Blooms =
    [
        ("Tulipa", BloomShape.Tulip), ("Crocus", BloomShape.Tulip), ("Colchicum", BloomShape.Tulip), ("Magnolia", BloomShape.Tulip),
        ("Narcissus", BloomShape.Trumpet), ("Lilium", BloomShape.Trumpet), ("Hemerocallis", BloomShape.Trumpet),
        ("Petunia", BloomShape.Trumpet), ("Allium", BloomShape.Ball), ("Echinops", BloomShape.Ball),
        ("Galanthus", BloomShape.Bell), ("Campanula", BloomShape.Bell), ("Fritillaria", BloomShape.Bell),
        ("Convallaria", BloomShape.Bell), ("Digitalis", BloomShape.Bell), ("Erica", BloomShape.Bell), ("Calluna", BloomShape.Bell),
        ("Lavandula", BloomShape.Spike), ("Salvia", BloomShape.Spike), ("Veronica", BloomShape.Spike), ("Agastache", BloomShape.Spike),
        ("Liatris", BloomShape.Spike), ("Lupinus", BloomShape.Spike), ("Delphinium", BloomShape.Spike),
        ("Hyacinthus", BloomShape.Spike), ("Muscari", BloomShape.Spike), ("Syringa", BloomShape.Spike),
        ("Buddleja", BloomShape.Spike), ("Wisteria", BloomShape.Spike), ("Astilbe", BloomShape.Plume), ("Miscanthus", BloomShape.Plume),
        ("Aster", BloomShape.Daisy), ("Symphyotrichum", BloomShape.Daisy), ("Echinacea", BloomShape.Daisy),
        ("Rudbeckia", BloomShape.Daisy), ("Helianthus", BloomShape.Daisy), ("Leucanthemum", BloomShape.Daisy),
        ("Gerbera", BloomShape.Daisy), ("Osteospermum", BloomShape.Daisy), ("Bellis", BloomShape.Daisy),
        ("Coreopsis", BloomShape.Daisy), ("Cosmos", BloomShape.Daisy), ("Dahlia", BloomShape.Rose), ("Rosa", BloomShape.Rose),
        ("Paeonia", BloomShape.Rose), ("Ranunculus", BloomShape.Rose), ("Phlox", BloomShape.Cluster),
        ("Sedum", BloomShape.Cluster), ("Verbena", BloomShape.Cluster), ("Achillea", BloomShape.Cluster),
        ("Hydrangea", BloomShape.Cluster), ("Rhododendron", BloomShape.Cluster), ("Viburnum", BloomShape.Cluster),
        ("Geranium", BloomShape.Anemone), ("Anemone", BloomShape.Anemone), ("Helleborus", BloomShape.Anemone),
        ("Primula", BloomShape.Anemone), ("Viola", BloomShape.Anemone), ("Clematis", BloomShape.Anemone),
        ("Forsythia", BloomShape.Star),
    ];

    public static Species? Read(string page, PlantListing listing)
    {
        var title = Title().Match(page);
        var start = page.IndexOf("id=\"description\"", StringComparison.Ordinal);
        if (!title.Success || start < 0) return null;

        var name = Plain(title.Groups[1].Value);
        var latin = Plain(title.Groups[2].Value) is { Length: > 0 } second ? second : name;
        var body = page[start..];
        if (name == latin) name = GermanName(Plain(Paragraph().Match(body).Groups[1].Value), name);
        var sections = Section().Matches(body)
            .DistinctBy(m => m.Groups[1].Value)
            .ToDictionary(m => Plain(m.Groups[1].Value), m => Plain(m.Groups[2].Value));
        var pictos = Picto().Matches(body).Select(m => (Name: Plain(m.Groups[1].Value), Value: Plain(m.Groups[2].Value))).ToList();
        var intro = Plain(Paragraph().Match(body).Groups[1].Value);
        var growth = sections.GetValueOrDefault("Wuchs") ?? intro;
        var habit = Habit().Match(growth).Groups[1].Value;

        var bloom = BloomMonths(sections.GetValueOrDefault("Blüte") ?? "", intro);
        var planting = sections.GetValueOrDefault("Pflanzzeit");
        var category = listing.Category;
        var flowerCategory = category is Flower or Bulb;
        var height = Metres(Height().Match(growth)) ?? Metres(Height().Match(intro));
        var width = Metres(Width().Match(growth)) ?? Metres(Width().Match(intro));

        var tree = Regex.IsMatch(habit, "baum", RegexOptions.IgnoreCase);
        var creeping = Creeping().IsMatch(habit);
        var cover = category is not (Bulb or Climber) && (height ?? 1) <= 0.4
            && (creeping || sections.GetValueOrDefault("Verwendungen")?.Contains("Bodendecker", StringComparison.Ordinal) == true && (height ?? 1) <= 0.3);
        var bulb = category == Bulb || flowerCategory && planting?.Contains("Zwiebeln", StringComparison.Ordinal) == true;
        var shape = category switch
        {
            Climber => PlantShape.Climber,
            Herb => PlantShape.Herb,
            Grass => PlantShape.Grass,
            Fern => PlantShape.Perennial,
            Rose when Regex.IsMatch(habit, "kletter|rank|Kletter", RegexOptions.IgnoreCase) => PlantShape.Climber,
            Conifer => tree || height >= 2 ? PlantShape.Conifer : cover ? PlantShape.GroundCover : PlantShape.Shrub,
            Woody or Rose => cover ? PlantShape.GroundCover : tree ? PlantShape.Tree : PlantShape.Shrub,
            _ => bulb ? PlantShape.Bulb : cover ? PlantShape.GroundCover : PlantShape.Perennial,
        };

        // vegetables and foliage plants are not what the flower groups are for
        if (bloom.Length == 0 && flowerCategory && !cover) return null;

        var (defaultSize, defaultHeight) = shape switch
        {
            PlantShape.Tree => (4.0, 6.0), PlantShape.Conifer => (2.0, 4.0), PlantShape.Shrub => (1.2, 1.5),
            PlantShape.Climber => (1.0, 2.5), PlantShape.GroundCover => (0.5, 0.15), _ => (0.4, 0.5),
        };
        var evergreen = Regex.IsMatch(intro, "immergrün|wintergrün") && !intro.Contains("sommergrün", StringComparison.Ordinal);
        var image = Image().Match(page);
        var dimensions = Dimensions().Match(growth);
        return new Species(listing.Key, name, latin, shape,
            Math.Clamp(width ?? defaultSize, 0.1, 20), Math.Clamp(height ?? defaultHeight, 0.05, 40), bloom,
            Colour(intro, name, latin) ?? "#c9b458", LeafColour(intro) ?? (shape == PlantShape.Conifer ? "#2f5d3a" : "#5f8f3e"), evergreen || shape == PlantShape.Conifer && !intro.Contains("sommergrün", StringComparison.Ordinal),
            Flower: bloom.Length == 0 ? null
                : Blooms.FirstOrDefault(b => latin.StartsWith(b.Genus + " ", StringComparison.Ordinal) || latin == b.Genus) is { Genus: not null } known ? known.Shape : BloomShape.Blossom,
            Info: new PlantInfo(
                "https://www.mauk-gartenwelt.de/" + listing.Key,
                image.Success ? MaukShop.Address + image.Groups[1].Value : null,
                [.. pictos.Where(p => p.Name == "Standort").Select(p => p.Value).Distinct()],
                string.Join(", ", pictos.Where(p => p.Name == "Wasser").Select(p => p.Value).Distinct()) is { Length: > 0 } water ? water : null,
                planting,
                sections.GetValueOrDefault("Boden"),
                dimensions.Success ? dimensions.Value : null,
                pictos.Any(p => p.Name == "Frosthart"),
                intro.Length > 0 ? intro : null,
                EasyCare: page.Contains("<li>pflegeleicht", StringComparison.Ordinal),
                Lifecycle: intro.Contains("einjährig") ? "annual" : intro.Contains("zweijährig") ? "biennial" : "perennial"));
    }

    /// <summary>Some pages carry only the Latin title; the intro then names the plant: "Der Gelbe Holunder (Sambucus canadensis) ist ...".</summary>
    private static string GermanName(string intro, string latin)
    {
        var found = German().Match(intro);
        if (!found.Success) return latin;
        var cultivar = Cultivar().Match(latin).Value;
        var german = found.Groups[1].Value;
        return cultivar.Length > 0 && !german.Contains(cultivar) ? $"{german} {cultivar}" : german;
    }

    /// <summary>"Von Juli bis Oktober" gives the months in between, also across the new year.</summary>
    private static int[] BloomMonths(string section, string intro)
    {
        var month = string.Join('|', Months);
        var range = Regex.Match(section, $@"(?:Von|Ab) ({month})(?: bis (?:in den )?({month}))?");
        if (!range.Success) range = Regex.Match(section, $@"\b(?:Im|im) ({month})()");
        if (!range.Success) range = Regex.Match(BloomSentence(intro), $@"ab (?:Anfang |Mitte |Ende )?({month})()", RegexOptions.IgnoreCase);
        if (!range.Success) return [];
        var from = Array.IndexOf(Months, range.Groups[1].Value);
        var to = range.Groups[2].Length > 0 ? Array.IndexOf(Months, range.Groups[2].Value) : from;
        return [.. Enumerable.Range(0, (to - from + 12) % 12 + 1).Select(i => (from + i) % 12 + 1)];
    }

    private static string BloomSentence(string intro) => Flowers().Match(intro).Value;

    private static string? Colour(string intro, string name, string latin)
    {
        var sentence = BloomSentence(intro);
        // the plant's own name must not count: "Rotbuche", "Rosa"
        foreach (var own in new[] { name, latin, latin.Split(' ')[0] }.Where(n => n.Length > 0))
            sentence = sentence.Replace(own, "", StringComparison.OrdinalIgnoreCase);
        // "sommergrün" describes the leaves
        var words = Foliage().Replace(Parentheses().Replace(sentence, ""), "");
        return Colours.Select(c => (At: words.IndexOf(c.Word, StringComparison.OrdinalIgnoreCase), c.Hex))
            .Where(c => c.At >= 0).OrderBy(c => c.At).Select(c => c.Hex).FirstOrDefault();
    }

    private static string? LeafColour(string intro)
    {
        var leaf = LeafPhrase().Match(intro).Value;
        return Leaves.FirstOrDefault(l => leaf.Contains(l.Word, StringComparison.OrdinalIgnoreCase)) is { Word: not null } known ? known.Hex : null;
    }

    /// <summary>The upper value of "60 cm bis 70 cm".</summary>
    private static double? Metres(Match match) =>
        match.Success && double.TryParse(match.Groups[1].Value.Replace(',', '.'), CultureInfo.InvariantCulture, out var value)
            ? match.Groups[2].Value == "cm" ? value / 100 : value
            : null;

    private static string Plain(string html) =>
        Spaces().Replace(WebUtility.HtmlDecode(Tags().Replace(html, " ")), " ").Trim();

    [GeneratedRegex(@"^(?:Der|Die|Das|Dieser|Diese|Dieses) ([^()]{3,60}?) \(")]
    private static partial Regex German();

    [GeneratedRegex("'[^']+'")]
    private static partial Regex Cultivar();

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

    // "Als aufrecht wachsender Großstrauch wird ..."
    [GeneratedRegex(@"^Als (.*?) wird ")]
    private static partial Regex Habit();

    [GeneratedRegex("kriechend|teppichbildend|mattenbildend|polsterbildend|flach", RegexOptions.IgnoreCase)]
    private static partial Regex Creeping();

    [GeneratedRegex(@"[^.]*Blüte[^.]*\.")]
    private static partial Regex Flowers();

    [GeneratedRegex(@"[^ ]+ (?:Blätter|Nadeln|Blattwedeln|Blätter-)")]
    private static partial Regex LeafPhrase();

    [GeneratedRegex(@"\([^)]*\)|'[^']*'")]
    private static partial Regex Parentheses();

    [GeneratedRegex(@"\w*grün\w*", RegexOptions.IgnoreCase)]
    private static partial Regex Foliage();

    [GeneratedRegex("<[^>]+>")]
    private static partial Regex Tags();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();
}
