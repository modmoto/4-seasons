using System.Globalization;
using FourSeasons.Application.Ports;
using FourSeasons.Domain.Common;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Adapters.Geodata;

/// <summary>The official aerial photos (DOP20, colour and infrared) of the LGL, open data (dl-de/by-2-0).</summary>
internal sealed class LglAerialImagery(HttpClient http) : IAerialImagery
{
    public async Task<AerialPixels?> ReadAsync(GeoPoint low, GeoPoint high, int width, int height,
        CancellationToken ct = default)
    {
        try
        {
            var colour = await PhotoAsync("RGB", "IMAGES_DOP_20_RGB", "C");
            var infrared = await PhotoAsync("CIR", "IMAGES_DOP_20_CIR", "CIR");
            return colour is null || infrared is null ? null : new(colour, infrared);
        }
        catch (Exception e) when (e is HttpRequestException or InvalidDataException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            throw new DomainException("Der Luftbild-Dienst ist nicht erreichbar. Versuche es später erneut.");
        }

        async Task<byte[]?> PhotoAsync(string kind, string layer, string service)
        {
            var box = string.Create(CultureInfo.InvariantCulture,
                $"{low.Latitude},{low.Longitude},{high.Latitude},{high.Longitude}");
            var response = await http.GetAsync(
                $"WMS_LGL-BW_ATKIS_DOP_20_{service}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS={layer}&STYLES=" +
                $"&CRS=EPSG:4326&BBOX={box}&WIDTH={width}&HEIGHT={height}&FORMAT=image/png", ct);
            response.EnsureSuccessStatusCode();
            if (response.Content.Headers.ContentType?.MediaType != "image/png") return null;
            var (w, h, rgb) = Png.Decode(await response.Content.ReadAsByteArrayAsync(ct));
            // outside the state the service answers with an empty white picture
            return w == width && h == height && rgb.Any(b => b != 255) ? rgb : null;
        }
    }
}
