using FourSeasons.Adapters.Mcp;
using Hangfire;
using Hangfire.Console;
using Hangfire.Dashboard;
using FourSeasons.Adapters.Geodata;
using FourSeasons.Adapters.Mongo;
using FourSeasons.Adapters.Rest;
using FourSeasons.Application;

var builder = WebApplication.CreateBuilder(args);

var mongo = builder.Configuration.GetSection("Mongo").Get<MongoOptions>() ?? new MongoOptions();
builder.Services
    .AddApplication()
    .AddGeodata()
    .AddMongo(mongo)
    .AddMongoSyncQueue(mongo);
builder.Services.AddAssistantAccess();
builder.Services.AddHostedService<PlantCatalogRefresh>();
// dashboard only – jobs run in the sync process (no AddHangfireServer here)
builder.Services.AddHangfire((sp, c) => c.UseStorage(sp.GetRequiredService<JobStorage>()).UseConsole());
builder.Services.AddSingleton(builder.Configuration.GetSection("Operator").Get<OperatorOptions>() ?? new OperatorOptions());
builder.Services.AddAppAuth(builder.Configuration.GetSection("Auth").Get<AuthOptions>() ?? new AuthOptions(),
    builder.Environment.IsDevelopment());

var app = builder.Build();

await app.Services.EnsureMongoIndexesAsync();

app.UseDomainErrors();
app.UseAuthentication();
app.UseAuthorization();
// serves the Blazor WASM assets and index.html for all page routes (StaticWebAssetSpaFallbackEnabled
// in FourSeasons.Web) – no MapFallbackToFile on top: two fallbacks are ambiguous (500)
app.MapStaticAssets();
app.MapApi();
app.MapAssistantAccess("/mcp").RequireAuthorization(Auth.Assistant);
app.MapHangfireDashboard("/hangfire", new DashboardOptions { Authorization = [new CheckedByEndpoint()] })
    .RequireAuthorization(Auth.Dashboard);

app.Run();

/// <summary>Hangfire would only let local requests in; the endpoint policy decides instead.</summary>
internal sealed class CheckedByEndpoint : IDashboardAuthorizationFilter
{
    public bool Authorize(DashboardContext context) => true;
}
