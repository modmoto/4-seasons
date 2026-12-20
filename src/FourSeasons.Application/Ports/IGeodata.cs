using FourSeasons.Domain.Gardens;

namespace FourSeasons.Application.Ports;

public sealed record Place(GeoPoint Location, string Name);

public interface IGeocoder
{
    Task<Place?> FindAsync(string address, CancellationToken ct = default);

    /// <summary>The address next to a location, if there is one.</summary>
    Task<string?> AddressAtAsync(GeoPoint location, CancellationToken ct = default);
}

public sealed record SurveyedBuilding(IReadOnlyList<GeoPoint> Outline, string Function);

/// <summary>What the official cadastre knows around a location. <paramref name="Parcel"/> is empty outside its area.</summary>
public sealed record Survey(IReadOnlyList<GeoPoint> Parcel, IReadOnlyList<SurveyedBuilding> Buildings,
    IReadOnlyList<IReadOnlyList<GeoPoint>> Streets);

/// <summary>Pixels of an official aerial photo and its infrared twin, three bytes each, first row in the north.</summary>
public sealed record AerialPixels(byte[] Colour, byte[] Infrared);

public interface IAerialImagery
{
    /// <summary>Null when there is no photo of this area.</summary>
    Task<AerialPixels?> ReadAsync(GeoPoint low, GeoPoint high, int width, int height, CancellationToken ct = default);
}

public interface ICadastre
{
    Task<Survey> SurveyAsync(GeoPoint location, CancellationToken ct = default);
}
