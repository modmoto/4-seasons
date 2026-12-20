using Microsoft.Extensions.DependencyInjection;
using FourSeasons.Application.Ports;

namespace FourSeasons.Adapters.Geodata;

public static class DependencyInjection
{
    public static IServiceCollection AddGeodata(this IServiceCollection services)
    {
        services.AddHttpClient<IGeocoder, NominatimGeocoder>(http => Configure(http, "https://nominatim.openstreetmap.org/"));
        services.AddHttpClient<ICadastre, LglCadastre>(http => Configure(http, "https://owsproxy.lgl-bw.de/owsproxy/wfs/"));
        services.AddHttpClient<IAerialImagery, LglAerialImagery>(http => Configure(http, "https://owsproxy.lgl-bw.de/owsproxy/ows/"));
        return services;

        static void Configure(HttpClient http, string address)
        {
            http.BaseAddress = new Uri(address);
            http.Timeout = TimeSpan.FromSeconds(30);
            // the usage policy of Nominatim asks for an identifying agent
            http.DefaultRequestHeaders.UserAgent.ParseAdd("FourSeasonsGardenPlanner/1.0");
        }
    }
}
