using Hangfire;
using Microsoft.Extensions.DependencyInjection;
using FourSeasons.Adapters.Mongo.Jobs;
using FourSeasons.Application.Ports;

namespace FourSeasons.Adapters.Mongo;

public static class DependencyInjection
{
    public static IServiceCollection AddMongo(this IServiceCollection services, MongoOptions options)
    {
        services.AddSingleton(options);
        services.AddSingleton<MongoContext>();
        services.AddScoped<IGardenRepository, GardenRepository>();
        services.AddScoped<ICalendarLinks, CalendarLinks>();
        services.AddScoped<IIdeaStore, IdeaStore>();
        services.AddScoped<IPlantStore, PlantStore>();
        return services;
    }

    /// <summary>The job storage shared by the API, which enqueues, and the sync process, which runs the jobs.</summary>
    public static IServiceCollection AddMongoSyncQueue(this IServiceCollection services, MongoOptions options)
    {
        services.AddSingleton<JobStorage>(_ => MongoJobStorage.Create(options));
        services.AddSingleton<IBackgroundJobClient>(sp => new BackgroundJobClient(sp.GetRequiredService<JobStorage>()));
        services.AddSingleton<ISyncQueue, HangfireSyncQueue>();
        return services;
    }

    /// <summary>Only for the sync process: it needs the plant source, which the API does not have.</summary>
    public static IServiceCollection AddPlantSyncJob(this IServiceCollection services) =>
        services.AddScoped<PlantSyncJob>();

    public static Task EnsureMongoIndexesAsync(this IServiceProvider services) =>
        services.GetRequiredService<MongoContext>().EnsureIndexesAsync();
}
