using System.ComponentModel;
using System.Security.Claims;
using ModelContextProtocol;
using ModelContextProtocol.Server;
using FourSeasons.Application.UseCases;
using FourSeasons.Domain.Care;
using FourSeasons.Domain.Catalog;
using FourSeasons.Domain.Common;
using FourSeasons.Domain.Plants;

namespace FourSeasons.Adapters.Mcp;

/// <summary>The tools an assistant sees; every call acts for the signed-in user.</summary>
[McpServerToolType]
internal sealed class GardenTools(Gardens gardens, CreateGarden create, GardenAssistant assistant)
{
    [McpServerTool(Name = "list_gardens", ReadOnly = true), Description("The user's gardens with their ids.")]
    public async Task<object> ListAsync(ClaimsPrincipal user, CancellationToken ct) =>
        (await gardens.ListAsync(Owner(user), ct)).Select(g => new { g.Id, g.Name, squareMetres = Math.Round(g.SquareMetres) });

    [McpServerTool(Name = "get_garden", ReadOnly = true), Description(
        "A garden's plan: plot boundary and everything on it. Coordinates are metres, x grows to the east, y to the north. " +
        "Place photographed things relative to the house, the street and the boundary.")]
    public async Task<object> GetAsync(ClaimsPrincipal user, Guid gardenId, CancellationToken ct)
    {
        var garden = await gardens.GetAsync(Owner(user), gardenId, ct) ?? throw new McpException("No such garden.");
        return new
        {
            garden.Id, garden.Name, boundary = garden.Boundary,
            items = garden.Items.Select(i => new
            {
                i.Id, kind = i.Kind.ToString(), i.Name, i.Type, i.SpeciesId, i.PlantName, i.Points,
                diameter = i.Size, i.Height, i.Suggested, care = CareCalendar.TasksOf(i),
            }),
        };
    }

    [McpServerTool(Name = "get_catalog", ReadOnly = true), Description(
        "Known plant species, object types and ground types. For a plant not listed, use the generic species of its shape " +
        "(tree, conifer, shrub, perennial, bulb, grass, climber, ground-cover) and set plantName. " +
        "search (German or Latin name) also finds flowers a shop offers.")]
    public static object Catalog(string? search = null) => new
    {
        species = Species.BuiltIn
            .Concat(string.IsNullOrWhiteSpace(search)
                ? []
                : Species.All.Where(s => s.Info is { Offered: true } && new PlantFilter { Text = search }.Matches(s, [])).Take(50))
            .Select(s => new { s.Id, s.Name, s.Latin, shape = s.Shape.ToString(), diameter = s.Size, s.Height }),
        objects = Furnishing.All.Select(f => new { f.Id, f.Name }),
        ground = Surface.Choosable.Select(s => new { s.Id, s.Name }),
        // added with add_ground, too
        houseParts = Annex.All.Select(a => new { a.Id, a.Name }),
    };

    [McpServerTool(Name = "create_garden"), Description("A new garden from a street address in Baden-Württemberg.")]
    public Task<object> CreateAsync(ClaimsPrincipal user, string address, CancellationToken ct) =>
        Guarded<object>(async () =>
        {
            var garden = await create.ExecuteAsync(Owner(user), address, ct);
            return new { garden.Id, garden.Name };
        });

    [McpServerTool(Name = "add_plants"), Description(
        "Adds plants as suggestions the user accepts in the app. Each needs speciesId, x and y. Names, care notes: German. " +
        "Give care tasks (kind, month, day 1-28, note) when the species' defaults do not fit.")]
    public Task<IReadOnlyList<Guid>> AddPlantsAsync(ClaimsPrincipal user, Guid gardenId, PlantDraft[] plants, CancellationToken ct) =>
        Guarded(() => assistant.AddPlantsAsync(Owner(user), gardenId, plants, ct));

    [McpServerTool(Name = "add_objects"), Description("Adds furniture and structures as suggestions; rotation in degrees.")]
    public Task<IReadOnlyList<Guid>> AddObjectsAsync(ClaimsPrincipal user, Guid gardenId, ObjectDraft[] objects, CancellationToken ct) =>
        Guarded(() => assistant.AddObjectsAsync(Owner(user), gardenId, objects, ct));

    [McpServerTool(Name = "add_ground"), Description(
        "Adds paved, gravel and other areas, or parts of the house (balcony, veranda, overhang, conservatory), as " +
        "suggestions, each with at least three corners. Lawn is the ground anyway.")]
    public Task<IReadOnlyList<Guid>> AddGroundAsync(ClaimsPrincipal user, Guid gardenId, GroundDraft[] areas, CancellationToken ct) =>
        Guarded(() => assistant.AddGroundAsync(Owner(user), gardenId, areas, ct));

    [McpServerTool(Name = "update_plant", Destructive = true), Description(
        "Changes a plant: only the given values. care replaces all its care tasks, which also changes the user's calendar.")]
    public Task<string> UpdatePlantAsync(ClaimsPrincipal user, Guid gardenId, Guid itemId, PlantDraft plant, CancellationToken ct) =>
        Guarded(async () => { await assistant.UpdatePlantAsync(Owner(user), gardenId, itemId, plant, ct); return "Geändert."; });

    [McpServerTool(Name = "remove_suggestion", Destructive = true), Description("Removes a suggestion that was wrong.")]
    public Task<string> RemoveAsync(ClaimsPrincipal user, Guid gardenId, Guid itemId, CancellationToken ct) =>
        Guarded(async () => { await assistant.RemoveSuggestionAsync(Owner(user), gardenId, itemId, ct); return "Entfernt."; });

    private static string Owner(ClaimsPrincipal user) =>
        user.FindFirst("sub")?.Value ?? throw new McpException("Not signed in.");

    // only McpException messages reach the assistant
    private static async Task<T> Guarded<T>(Func<Task<T>> call)
    {
        try { return await call(); }
        catch (DomainException e) { throw new McpException(e.Message); }
    }
}
