using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using FourSeasons.Application.UseCases;
using FourSeasons.Contracts;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Adapters.Rest;

internal static class Endpoints
{
    public static void MapApi(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api");

        api.MapGet("/operator", (OperatorOptions options) =>
            options.ToDto() is { } known ? Results.Ok(known) : Results.NotFound());

        api.MapGet("/auth-config", (AuthOptions auth) => new AuthConfigDto(auth.Authority,
            auth.ClientId, ["openid", "profile", "email", "roles", auth.Audience, "offline_access"], // a refresh token
            auth.Open));

        MapGardens(api.MapGroup("/gardens").RequireAuthorization(Auth.Member));

        api.MapGroup("/ideas").RequireAuthorization(Auth.Member).MapIdeas(Owner);

        api.MapPost("/calendar/link", async (ClaimsPrincipal user, CalendarLinkRequestDto body, CalendarFeed feed, CancellationToken ct) =>
                new CalendarLinkDto($"calendar/{await feed.LinkAsync(Owner(user), body.Renew, ct)}.ics"))
            .RequireAuthorization(Auth.Member);

        // calendar apps cannot sign in: the secret token in the address is the key
        app.MapGet("/calendar/{token}.ics", async (string token, CalendarFeed feed, CancellationToken ct) =>
            await feed.EntriesAsync(token, ct) is { } entries
                ? Results.Text(Ics.Write(entries, DateTime.UtcNow), "text/calendar; charset=utf-8")
                : Results.NotFound());

        api.MapGet("/plants", async (PlantCatalog catalog, CancellationToken ct) => await catalog.LoadAsync(ct))
            .RequireAuthorization(Auth.Member);

        api.MapGet("/me", (ClaimsPrincipal user) => new MeDto(user.Identity?.Name, user.IsInRole(Roles.Admin)))
            .RequireAuthorization();

        // signing out also closes the dashboard in this browser; needs no sign-in, it only takes away
        api.MapDelete("/dashboard-session", async (HttpContext context) =>
        {
            await context.SignOutAsync(Auth.Dashboard);
            return Results.NoContent();
        });

        MapAdmin(api.MapGroup("/admin").RequireAuthorization(Auth.Admin));
    }

    private static void MapAdmin(RouteGroupBuilder admin)
    {
        admin.MapPost("/sync", (RequestSurroundingsRefresh surroundings, RequestPlantSync plants) =>
        {
            surroundings.Execute();
            plants.Execute();
            return Results.Accepted();
        });

        // lets this browser open /hangfire for a while
        admin.MapPost("/dashboard-session", async (HttpContext context) =>
        {
            await context.SignInAsync(Auth.Dashboard, Auth.ForDashboard(context.User));
            return Results.NoContent();
        });
    }

    private static void MapGardens(RouteGroupBuilder gardens)
    {
        gardens.MapGet("/", async (ClaimsPrincipal user, Gardens all, CancellationToken ct) =>
            (await all.ListAsync(Owner(user), ct)).Select(g => new GardenSummaryDto(g.Id, g.Name, g.SquareMetres)));

        gardens.MapPost("/", async (ClaimsPrincipal user, CreateGardenDto body, CreateGarden create, CancellationToken ct) =>
            await create.ExecuteAsync(Owner(user), body.Address, ct));

        // in the body: a location does not belong into URLs and their logs
        gardens.MapPost("/address", async (LocationDto body, FindAddress find, CancellationToken ct) =>
            new AddressDto(await find.ExecuteAsync(new GeoPoint(body.Latitude, body.Longitude), ct)));

        // suggestions only: the app adds them to the plan, where they can be undone
        gardens.MapPost("/detect", async (Garden body, DetectGround detect, CancellationToken ct) =>
            await detect.ExecuteAsync(body, ct));

        gardens.MapGet("/{id:guid}", async (ClaimsPrincipal user, Guid id, Gardens all, CancellationToken ct) =>
            await all.GetAsync(Owner(user), id, ct) is { } garden ? Results.Ok(garden) : Results.NotFound());

        gardens.MapPut("/{id:guid}", async (ClaimsPrincipal user, Guid id, Garden body, Gardens all, CancellationToken ct) =>
        {
            try
            {
                return await all.SaveAsync(Owner(user), id, body, ct) is { } revision
                    ? Results.Ok(new RevisionDto(revision)) : Results.NotFound();
            }
            catch (OutdatedException e) { return Results.Conflict(new ErrorDto(e.Message)); }
        });

        gardens.MapDelete("/{id:guid}", async (ClaimsPrincipal user, Guid id, Gardens all, CancellationToken ct) =>
        {
            await all.DeleteAsync(Owner(user), id, ct);
            return Results.NoContent();
        });
    }

    private static string Owner(ClaimsPrincipal user) =>
        user.FindFirst("sub")?.Value ?? throw new InvalidOperationException("Access token without subject.");
}
