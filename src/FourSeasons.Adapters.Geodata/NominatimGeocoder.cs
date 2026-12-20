using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using FourSeasons.Application.Ports;
using FourSeasons.Domain.Common;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Adapters.Geodata;

/// <summary>Address search of OpenStreetMap.</summary>
internal sealed class NominatimGeocoder(HttpClient http) : IGeocoder
{
    private sealed record Hit(string Lat, string Lon, Address? Address, [property: JsonPropertyName("display_name")] string DisplayName);

    private sealed record Address(string? Road, [property: JsonPropertyName("house_number")] string? HouseNumber,
        string? City, string? Town, string? Village);

    public async Task<Place?> FindAsync(string address, CancellationToken ct = default)
    {
        List<Hit>? hits;
        try
        {
            hits = await http.GetFromJsonAsync<List<Hit>>(
                $"search?format=jsonv2&addressdetails=1&limit=1&q={Uri.EscapeDataString(address)}", ct);
        }
        catch (HttpRequestException) { throw new DomainException("Die Adresssuche ist nicht erreichbar. Versuche es später erneut."); }
        if (hits is not [var hit]) return null;

        return new Place(new GeoPoint(double.Parse(hit.Lat, CultureInfo.InvariantCulture),
            double.Parse(hit.Lon, CultureInfo.InvariantCulture)), Name(hit));
    }

    public async Task<string?> AddressAtAsync(GeoPoint location, CancellationToken ct = default)
    {
        Hit? hit;
        try
        {
            hit = await http.GetFromJsonAsync<Hit>(FormattableString.Invariant(
                $"reverse?format=jsonv2&addressdetails=1&zoom=18&lat={location.Latitude}&lon={location.Longitude}"), ct);
        }
        catch (HttpRequestException) { throw new DomainException("Die Adresssuche ist nicht erreichbar. Versuche es später erneut."); }
        return hit?.Address is null ? null : Name(hit);
    }

    private static string Name(Hit hit)
    {
        var a = hit.Address;
        return a?.Road is null ? hit.DisplayName
            : $"{a.Road} {a.HouseNumber}, {a.City ?? a.Town ?? a.Village}".Replace(" ,", ",");
    }
}
