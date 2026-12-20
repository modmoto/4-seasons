using Microsoft.Extensions.DependencyInjection;
using FourSeasons.Application.UseCases;

namespace FourSeasons.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddScoped<CreateGarden>();
        services.AddScoped<FindAddress>();
        services.AddScoped<DetectGround>();
        services.AddScoped<Gardens>();
        services.AddScoped<GardenAssistant>();
        services.AddScoped<CalendarFeed>();
        services.AddScoped<IdeaBook>();
        services.AddScoped<RequestSurroundingsRefresh>();
        services.AddScoped<RequestPlantSync>();
        services.AddScoped<PlantCatalog>();
        return services;
    }

    /// <summary>Only for the sync process.</summary>
    public static IServiceCollection AddSync(this IServiceCollection services)
    {
        services.AddScoped<RefreshSurroundings>();
        services.AddScoped<SyncPlants>();
        return services;
    }
}
