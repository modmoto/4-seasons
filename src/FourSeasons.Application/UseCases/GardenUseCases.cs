using FourSeasons.Application.Ports;
using FourSeasons.Domain.Common;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Application.UseCases;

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

public sealed class CreateGarden(IGeocoder geocoder, ICadastre cadastre, IGardenRepository gardens)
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

    /// <summary>False when the user has no such garden.</summary>
    public async Task<bool> SaveAsync(string owner, Guid id, Garden garden, CancellationToken ct = default)
    {
        if (await gardens.GetAsync(owner, id, ct) is null) return false;
        garden.Id = id;
        garden.Validate();
        await gardens.SaveAsync(owner, garden, ct);
        return true;
    }

    public Task DeleteAsync(string owner, Guid id, CancellationToken ct = default) =>
        gardens.DeleteAsync(owner, id, ct);
}
