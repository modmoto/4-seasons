using System.Globalization;
using System.Text.Json;
using FourSeasons.Application.Ports;
using FourSeasons.Domain.Common;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Adapters.Geodata;

/// <summary>
/// The official cadastre (ALKIS) of Baden-Württemberg, open data of the LGL (dl-de/by-2-0).
/// Outside the state the service answers with nothing.
/// </summary>
internal sealed class LglCadastre(HttpClient http) : ICadastre
{
    private const string Crs = "urn:ogc:def:crs:EPSG::4326";

    public async Task<Survey> SurveyAsync(GeoPoint location, CancellationToken ct = default)
    {
        try
        {
            var parcels = await QueryAsync("v_al_flurstueck", location, 1, ct);
            var parcel = parcels.Select(f => f.Ring).FirstOrDefault(r => Contains(r, location)) ?? [];
            var buildings = await QueryAsync("v_al_gebaeude", location, 70, ct);
            var usage = await QueryAsync("v_al_tatsaechliche_nutzung", location, 60, ct);
            return new Survey(parcel,
                [.. buildings.Select(f => new SurveyedBuilding(f.Ring, f.Text("gebaeudefunktion_name")))],
                [.. usage.Where(f => f.Mentions("Stra") || f.Mentions("Weg")).Select(f => f.Ring)]);
        }
        catch (Exception e) when (e is HttpRequestException or JsonException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            throw new DomainException("Das Kataster ist nicht erreichbar. Versuche es später erneut.");
        }
    }

    private sealed record Feature(IReadOnlyList<GeoPoint> Ring, JsonElement Properties)
    {
        public string Text(string name) =>
            Properties.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";

        public bool Mentions(string part) => Properties.EnumerateObject()
            .Any(p => p.Value.ValueKind == JsonValueKind.String && p.Value.GetString()!.StartsWith(part));
    }

    private async Task<List<Feature>> QueryAsync(string layer, GeoPoint at, double reach, CancellationToken ct)
    {
        var origin = at;
        var low = origin.ToGeo(new Point(-reach, -reach));
        var high = origin.ToGeo(new Point(reach, reach));
        var box = string.Create(CultureInfo.InvariantCulture,
            $"{low.Latitude},{low.Longitude},{high.Latitude},{high.Longitude},{Crs}");
        var url = $"WFS_LGL-BW_ALKIS?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=nora:{layer}" +
                  $"&BBOX={box}&SRSNAME={Crs}&OUTPUTFORMAT=application/json&COUNT=400";
        await using var stream = await http.GetStreamAsync(url, ct);
        using var json = await JsonDocument.ParseAsync(stream, cancellationToken: ct);

        var features = new List<Feature>();
        foreach (var feature in json.RootElement.GetProperty("features").EnumerateArray())
        {
            var geometry = feature.GetProperty("geometry");
            var coordinates = geometry.GetProperty("coordinates");
            var polygons = geometry.GetProperty("type").GetString() == "MultiPolygon"
                ? coordinates.EnumerateArray().ToList() : [coordinates];
            var properties = feature.GetProperty("properties").Clone();
            // only the outer ring; the service writes longitude before latitude
            foreach (var polygon in polygons)
                features.Add(new Feature([.. polygon[0].EnumerateArray()
                    .Select(c => new GeoPoint(c[1].GetDouble(), c[0].GetDouble()))], properties));
        }
        return features;
    }

    private static bool Contains(IReadOnlyList<GeoPoint> ring, GeoPoint p) =>
        Polygon.Contains([.. ring.Select(p.ToLocal)], new Point(0, 0));
}
