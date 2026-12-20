using System.Text.Json.Serialization;
using FourSeasons.Domain.Gardens;
using FourSeasons.Domain.Plants;

namespace FourSeasons.Domain.Care;

[JsonConverter(typeof(JsonStringEnumConverter<CareKind>))]
public enum CareKind { Prune, Sow, Plant, Fertilize, Harvest, Other }

/// <summary>Work that returns every year; <paramref name="Note"/> says what an <see cref="CareKind.Other"/> task is.</summary>
public sealed record CareTask(CareKind Kind, int Month, int Day = 1, string? Note = null)
{
    public const int MaxPerItem = 20;
    public const int MaxDay = 28; // exists in every month

    public string Label => !string.IsNullOrWhiteSpace(Note) ? Note.Trim() : NameOf(Kind);

    public static string NameOf(CareKind kind) => kind switch
    {
        CareKind.Prune => "Schneiden",
        CareKind.Sow => "Säen",
        CareKind.Plant => "Pflanzen",
        CareKind.Fertilize => "Düngen",
        CareKind.Harvest => "Ernten",
        _ => "Sonstiges",
    };
}

/// <summary>One line of the care calendar: the same work on all plants of a species.</summary>
public sealed record CareEntry(string SpeciesId, string Title, int Month, int Day, int Plants);

public static class CareCalendar
{
    private static readonly Dictionary<string, CareTask[]> Defaults = new()
    {
        ["apple"] = [new(CareKind.Prune, 2), new(CareKind.Harvest, 9)],
        ["pear"] = [new(CareKind.Prune, 2), new(CareKind.Harvest, 9)],
        ["cherry"] = [new(CareKind.Harvest, 7), new(CareKind.Prune, 8)],
        ["plum"] = [new(CareKind.Prune, 8), new(CareKind.Harvest, 9)],
        ["walnut"] = [new(CareKind.Prune, 8), new(CareKind.Harvest, 10)],
        ["magnolia"] = [new(CareKind.Prune, 6)],
        ["maple"] = [new(CareKind.Prune, 8)],
        ["birch"] = [new(CareKind.Prune, 9)],
        ["yew"] = [new(CareKind.Prune, 7)],
        ["boxwood"] = [new(CareKind.Prune, 6), new(CareKind.Prune, 9)],
        ["hedge"] = [new(CareKind.Prune, 6)],
        ["forsythia"] = [new(CareKind.Prune, 5)],
        ["lilac"] = [new(CareKind.Prune, 6)],
        ["rhododendron"] = [new(CareKind.Fertilize, 4), new(CareKind.Other, 6, 15, "Verblühtes entfernen")],
        ["hydrangea"] = [new(CareKind.Prune, 3)],
        ["butterfly-bush"] = [new(CareKind.Prune, 3)],
        ["rose"] = [new(CareKind.Prune, 3, 15), new(CareKind.Fertilize, 4), new(CareKind.Fertilize, 6, 15)],
        ["currant"] = [new(CareKind.Harvest, 7), new(CareKind.Prune, 8)],
        ["wisteria"] = [new(CareKind.Prune, 2), new(CareKind.Prune, 8)],
        ["clematis"] = [new(CareKind.Prune, 2)],
        ["snowdrop"] = [new(CareKind.Plant, 9)],
        ["crocus"] = [new(CareKind.Plant, 9)],
        ["daffodil"] = [new(CareKind.Plant, 9)],
        ["tulip"] = [new(CareKind.Plant, 10)],
        ["allium"] = [new(CareKind.Plant, 9)],
        ["peony"] = [new(CareKind.Prune, 10)],
        ["lavender"] = [new(CareKind.Prune, 3), new(CareKind.Prune, 8)],
        ["sage"] = [new(CareKind.Prune, 3)],
        ["thyme"] = [new(CareKind.Prune, 4)],
        ["herbs"] = [new(CareKind.Sow, 4), new(CareKind.Harvest, 7)],
        ["coneflower"] = [new(CareKind.Prune, 3)],
        ["sunflower"] = [new(CareKind.Sow, 4, 15)],
        ["aster"] = [new(CareKind.Prune, 11)],
        ["hellebore"] = [new(CareKind.Plant, 10)],
        ["periwinkle"] = [new(CareKind.Prune, 3)],
        ["ivy"] = [new(CareKind.Prune, 7)],
        ["phlox"] = [new(CareKind.Prune, 6)],
        ["bugle"] = [new(CareKind.Plant, 4)],
        ["sedum"] = [new(CareKind.Prune, 3)],
        ["strawberry"] = [new(CareKind.Harvest, 6), new(CareKind.Plant, 8), new(CareKind.Fertilize, 8, 15)],
        ["primrose"] = [new(CareKind.Plant, 3)],
        ["pansy"] = [new(CareKind.Sow, 7), new(CareKind.Plant, 10)],
        ["forget-me-not"] = [new(CareKind.Sow, 7)],
        ["cranesbill"] = [new(CareKind.Prune, 7)],
        ["daisy"] = [new(CareKind.Prune, 8)],
        ["marigold"] = [new(CareKind.Sow, 4)],
        ["dahlia"] = [new(CareKind.Plant, 5), new(CareKind.Other, 10, 15, "Knollen ausgraben")],
        ["grass"] = [new(CareKind.Prune, 3)],
    };

    public static IReadOnlyList<CareTask> DefaultsFor(string? speciesId) =>
        speciesId is not null && Defaults.TryGetValue(speciesId, out var tasks) ? tasks : [];

    /// <summary>The user's own tasks of a plant, or else what its species needs.</summary>
    public static IReadOnlyList<CareTask> TasksOf(Item item) => item.Care ?? DefaultsFor(item.SpeciesId);

    public static IReadOnlyList<CareEntry> Of(IEnumerable<Item> items) => [.. items
        .Where(i => i.Kind is ItemKind.Plant or ItemKind.Bed)
        .SelectMany(i => Species.Find(i.SpeciesId) is { } species
            ? TasksOf(i).Select(t => (species.Id, Title: $"{t.Label}: {i.PlantName ?? species.Name}", t.Month, t.Day))
            : [])
        .GroupBy(e => e)
        .Select(g => new CareEntry(g.Key.Id, g.Key.Title, g.Key.Month, g.Key.Day, g.Count()))
        .OrderBy(e => e.Month).ThenBy(e => e.Day).ThenBy(e => e.Title)];
}
