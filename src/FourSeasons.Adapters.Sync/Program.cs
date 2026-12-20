using Hangfire;
using Hangfire.Console;
using FourSeasons.Adapters.Geodata;
using FourSeasons.Adapters.Mauk;
using FourSeasons.Adapters.Mongo;
using FourSeasons.Adapters.Mongo.Jobs;
using FourSeasons.Application;
using FourSeasons.Application.UseCases;

// Separate process: pulls external data into our database with Hangfire. The API only enqueues.
var builder = WebApplication.CreateBuilder(args);

var mongo = builder.Configuration.GetSection("Mongo").Get<MongoOptions>() ?? new MongoOptions();
builder.Services
    .AddApplication()
    .AddSync()
    .AddPlantSyncJob()
    .AddGeodata()
    .AddMauk()
    .AddMongo(mongo)
    .AddMongoSyncQueue(mongo);

builder.Services.AddHangfire((sp, c) => c.UseStorage(sp.GetRequiredService<JobStorage>()).UseConsole());
// one worker: requests to external systems stay sequential
builder.Services.AddHangfireServer(o => o.WorkerCount = 1);

var app = builder.Build();
await app.Services.EnsureMongoIndexesAsync();

// on the first of each month at 04:00 UTC
app.Services.GetRequiredService<IRecurringJobManager>().AddOrUpdate<RefreshSurroundings>("refresh-surroundings",
    s => s.ExecuteAsync(CancellationToken.None), Cron.Monthly(1, 4));

// every night at 03:00 UTC
app.Services.GetRequiredService<IRecurringJobManager>().AddOrUpdate<PlantSyncJob>("sync-plants",
    s => s.ExecuteAsync(null, CancellationToken.None), Cron.Daily(3));

// Dashboard: local requests only (Hangfire default)
app.MapHangfireDashboard("/hangfire");

app.MapGet("/", () => Results.Text("""
    FourSeasons Sync
    POST /sync       – refresh the surroundings now
    POST /sync/plants – fetch the plants now
    GET  /hangfire   – jobs
    """));

app.MapPost("/sync", (RequestSurroundingsRefresh request) =>
{
    request.Execute();
    return Results.Accepted();
});

app.MapPost("/sync/plants", (RequestPlantSync request) =>
{
    request.Execute();
    return Results.Accepted();
});

app.Run();
