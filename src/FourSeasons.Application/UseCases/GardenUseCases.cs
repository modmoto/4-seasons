using FourSeasons.Application.Ports;
using FourSeasons.Domain.Common;
using FourSeasons.Domain.Detection;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Application.UseCases;

/// <summary>The garden was changed elsewhere since it was loaded.</summary>
public sealed class OutdatedException() : Exception("Der Garten wurde woanders geändert.");

/// <summary>Turns a survey of the cadastre into the objects of a garden.</summary>
internal static class SurveyMapping
{
    private const double BuildingReach = 55;
    private const double StreetReach = 60;

    public static List<Point> Ring(GeoPoint origin, IEnumerable<GeoPoint> ring)
    {
        var points = ring.Select(origin.ToLocal).ToList();
        if (points.Count > 1 && points[0] == points[^1]) points.RemoveAt(points.Count - 1);
        return points;
    }

    /// <summary>Survey points closer than half a metre would be two handles on top of each other.</summary>
    public static List<Point> Corners(List<Point> ring) => [.. ring.Where((p, i) =>
    {
        var next = ring[(i + 1) % ring.Count];
        return Math.Abs(p.X - next.X) + Math.Abs(p.Y - next.Y) >= 0.75;
    })];

    public static IEnumerable<Item> Items(GeoPoint origin, Survey survey, IReadOnlyList<Point> plot)
    {
        foreach (var building in survey.Buildings)
        {
            var points = Ring(origin, building.Outline);
            if (points.Count < 3) continue;
            var centre = Polygon.Centre(points);
            if (Math.Max(Math.Abs(centre.X), Math.Abs(centre.Y)) > BuildingReach) continue;
            var own = plot.Count > 2 && Polygon.Contains(plot, centre);
            var garage = building.Function.Contains("Garage", StringComparison.OrdinalIgnoreCase)
                || building.Function.Contains("Schuppen", StringComparison.OrdinalIgnoreCase);
            var house = building.Function.Contains("Wohn", StringComparison.OrdinalIgnoreCase);
            yield return new Item
            {
                Kind = !own ? ItemKind.NeighbourBuilding : house ? ItemKind.House : garage ? ItemKind.Garage : ItemKind.Building,
                Name = !own ? "Nachbar" : house ? "Haus" : garage ? "Garage" : "Gebäude",
                Height = garage ? 2.6 : house ? 5.5 : 3,
                Points = points,
            };
        }
        foreach (var street in survey.Streets)
        {
            var points = Polygon.Clip(Ring(origin, street), StreetReach);
            if (points.Count is >= 3 and <= Garden.MaxCorners)
                yield return new Item { Kind = ItemKind.Street, Name = "Straße", Points = [.. points], Height = 0 };
        }
    }
}

/// <summary>Suggests what is on the ground and which trees stand there, from the aerial photo.</summary>
public sealed class DetectGround(IAerialImagery imagery)
{
    private const double PixelSize = 0.25;

    public async Task<List<Item>> ExecuteAsync(Garden garden, CancellationToken ct = default)
    {
        garden.Validate();
        var plot = garden.Boundary;
        Point min = new(plot.Min(p => p.X) - 1, plot.Min(p => p.Y) - 1), max = new(plot.Max(p => p.X) + 1, plot.Max(p => p.Y) + 1);
        int width = (int)((max.X - min.X) / PixelSize), height = (int)((max.Y - min.Y) / PixelSize);
        if (width is < 1 or > 1200 || height is < 1 or > 1200)
            throw new DomainException("Das Grundstück ist für die Erkennung zu groß.");

        var pixels = await imagery.ReadAsync(garden.Origin.ToGeo(min), garden.Origin.ToGeo(max), width, height, ct)
            ?? throw new DomainException("Für dieses Grundstück gibt es kein Luftbild.");
        return GroundDetector.Detect(new(width, height, pixels.Colour, pixels.Infrared, min, max), plot,
            [.. garden.Items.Where(i => i.Kind is ItemKind.House or ItemKind.Building or ItemKind.Garage)
                .Select(i => i.Points)]);
    }
}

public sealed class CreateGarden(IGeocoder geocoder, ICadastre cadastre, DetectGround detect, IGardenRepository gardens)
{
    public async Task<Garden> ExecuteAsync(string owner, string? address, CancellationToken ct = default)
    {
        address = address?.Trim();
        if (address is not { Length: >= 5 and <= 200 }) throw new DomainException("Gib Straße, Hausnummer und Ort ein.");

        var place = await geocoder.FindAsync(address, ct)
            ?? throw new DomainException("Diese Adresse wurde nicht gefunden.");
        var survey = await cadastre.SurveyAsync(place.Location, ct);

        var origin = place.Location;
        var plot = SurveyMapping.Corners(SurveyMapping.Ring(origin, survey.Parcel));
        // no parcel known here: start with a rectangle the user drags into place
        if (plot.Count < 3) plot = [new(-10, -12), new(10, -12), new(10, 12), new(-10, 12)];

        var garden = new Garden
        {
            Name = place.Name,
            Origin = origin,
            Boundary = plot,
            Items = [.. SurveyMapping.Items(origin, survey, plot)],
        };
        garden.Validate();
        try { garden.Items.AddRange(await detect.ExecuteAsync(garden, ct)); }
        catch (DomainException) { /* the garden is still usable, detection can be started again */ }
        await gardens.SaveAsync(owner, garden, ct);
        return garden;
    }
}

public sealed class FindAddress(IGeocoder geocoder)
{
    public async Task<string> ExecuteAsync(GeoPoint location, CancellationToken ct = default)
    {
        if (location.Latitude is not (>= -90 and <= 90) || location.Longitude is not (>= -180 and <= 180))
            throw new DomainException("Der Standort ist ungültig.");
        return await geocoder.AddressAtAsync(location, ct)
            ?? throw new DomainException("An diesem Standort wurde keine Adresse gefunden.");
    }
}

public sealed class Gardens(IGardenRepository gardens)
{
    public Task<IReadOnlyList<Garden>> ListAsync(string owner, CancellationToken ct = default) =>
        gardens.ListAsync(owner, ct);

    public Task<Garden?> GetAsync(string owner, Guid id, CancellationToken ct = default) =>
        gardens.GetAsync(owner, id, ct);

    /// <summary>Returns the new revision, or null when the user has no such garden.</summary>
    public async Task<int?> SaveAsync(string owner, Guid id, Garden garden, CancellationToken ct = default)
    {
        if (await gardens.GetAsync(owner, id, ct) is not { } stored) return null;
        if (stored.Revision != garden.Revision) throw new OutdatedException();
        garden.Id = id;
        garden.Revision++;
        garden.Validate();
        await gardens.SaveAsync(owner, garden, ct);
        return garden.Revision;
    }

    public Task DeleteAsync(string owner, Guid id, CancellationToken ct = default) =>
        gardens.DeleteAsync(owner, id, ct);
}
