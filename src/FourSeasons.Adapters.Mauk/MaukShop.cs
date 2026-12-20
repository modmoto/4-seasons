using System.Text.RegularExpressions;
using FourSeasons.Application.Ports;
using FourSeasons.Domain.Plants;

namespace FourSeasons.Adapters.Mauk;

/// <summary>The plant lexicon of Mauk Gartenwelt: perennials, bulbs and bedding flowers, no trees.</summary>
internal sealed partial class MaukShop(HttpClient http) : IPlantSource
{
    public const string Address = "https://mauk-gartenwelt.de/";
    private static readonly TimeSpan Pause = TimeSpan.FromMilliseconds(500);
    // a plant in several groups belongs to the first one listed here
    private static readonly (string Path, string Category)[] Categories =
    [
        ("kletterpflanzen", MaukPage.Climber), ("kraeuter", MaukPage.Herb), ("graeser", MaukPage.Grass),
        ("bambus", MaukPage.Grass), ("rosen", MaukPage.Rose), ("rhododendron-und-azaleen", MaukPage.Woody),
        ("heide", MaukPage.Woody), ("obst", MaukPage.Woody), ("nadelgehoelze", MaukPage.Conifer),
        ("laubgehoelze", MaukPage.Woody), ("farne", MaukPage.Fern), ("zwiebel-und-knollenpflanzen", MaukPage.Bulb),
        ("beet-und-balkon", MaukPage.Flower), ("stauden", MaukPage.Flower),
    ];

    public int Version => MaukPage.Version;

    public async Task<IReadOnlyList<PlantListing>> ListAsync(CancellationToken ct = default)
    {
        var all = new List<PlantListing>();
        foreach (var (name, category) in Categories)
        {
            var path = "pflanzenlexikon/" + name;
            await Task.Delay(Pause, ct);
            // the request the page itself sends to fill its list, with one page holding everything
            using var form = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["Search.Method"] = "SinglePage",
                ["Search.Mode"] = "Tiles",
                ["Search.PageIndex"] = "0",
                ["Search.SortOrderType"] = "0",
                ["Search.SortOrderDirection"] = "0",
                ["Search.PageSize"] = "5000",
                ["Instance"] = "Search",
            });
            using var request = new HttpRequestMessage(HttpMethod.Post, path) { Content = form };
            request.Headers.Add("X-Requested-With", "XMLHttpRequest");
            using var response = await http.SendAsync(request, ct);
            response.EnsureSuccessStatusCode();
            var keys = Keys(await response.Content.ReadAsStringAsync(ct));
            // a missing category must not look like dropped plants
            if (keys.Count == 0) throw new HttpRequestException($"No plants under {path}.");
            all.AddRange(keys.Select(k => new PlantListing(k, category)));
        }
        return [.. all.DistinctBy(l => l.Key)];
    }

    public async Task<Species?> FetchAsync(PlantListing listing, CancellationToken ct = default)
    {
        await Task.Delay(Pause, ct);
        return MaukPage.Read(await http.GetStringAsync(listing.Key, ct), listing);
    }

    internal static IReadOnlyList<string> Keys(string list) => [.. Item().Matches(list).Select(m => m.Groups[1].Value)];

    [GeneratedRegex(@"<figure>\s*<a href=""/([a-z0-9-]+)""")]
    private static partial Regex Item();
}
