using System.Net;
using Microsoft.Extensions.DependencyInjection;
using FourSeasons.Application.Ports;

namespace FourSeasons.Adapters.Mauk;

public static class DependencyInjection
{
    public static IServiceCollection AddMauk(this IServiceCollection services)
    {
        services.AddHttpClient<IPlantSource, MaukShop>(http =>
            {
                http.BaseAddress = new Uri(MaukShop.Address);
                http.Timeout = TimeSpan.FromSeconds(60);
                http.DefaultRequestHeaders.UserAgent.ParseAdd("FourSeasonsGardenPlanner/1.0");
            })
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AutomaticDecompression = DecompressionMethods.All });
        return services;
    }
}
