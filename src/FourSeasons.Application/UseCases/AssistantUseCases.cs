using FourSeasons.Application.Ports;
using FourSeasons.Domain.Care;
using FourSeasons.Domain.Catalog;
using FourSeasons.Domain.Common;
using FourSeasons.Domain.Gardens;
using FourSeasons.Domain.Plants;

namespace FourSeasons.Application.UseCases;

/// <summary>A plant as an assistant describes it; null leaves the value of the species or what is there.</summary>
public sealed record PlantDraft(string? SpeciesId = null, string? PlantName = null, double? X = null, double? Y = null,
    double? Diameter = null, double? Height = null, int[]? BloomMonths = null, string? BloomColor = null,
    CareTask[]? Care = null);

public sealed record ObjectDraft(string Type, double X, double Y, double Rotation = 0);

public sealed record GroundDraft(string Type, Point[] Points);

/// <summary>What an assistant may do with a user's gardens: what it adds is a suggestion the user accepts.</summary>
public sealed class GardenAssistant(IGardenRepository gardens)
{
    // assistants call several tools at once; each change reads and writes the whole garden
    private static readonly SemaphoreSlim Changing = new(1, 1);

    public Task<IReadOnlyList<Guid>> AddPlantsAsync(string owner, Guid gardenId, IReadOnlyList<PlantDraft> plants,
        CancellationToken ct = default) => ChangeAsync(owner, gardenId, garden => plants.Select(draft =>
    {
        var species = Species.Find(draft.SpeciesId)
            ?? throw new DomainException($"Unbekannte speciesId '{draft.SpeciesId}'. Nutze eine aus dem Katalog.");
        if (draft is not { X: { } x, Y: { } y }) throw new DomainException("x und y fehlen.");
        var item = new Item
        {
            Kind = ItemKind.Plant, SpeciesId = species.Id, Name = species.Name, Points = [At(x, y)],
            Size = species.Size, Height = species.Height, Suggested = true,
        };
        Apply(item, draft);
        return item;
    }), ct);

    public Task<IReadOnlyList<Guid>> AddObjectsAsync(string owner, Guid gardenId, IReadOnlyList<ObjectDraft> objects,
        CancellationToken ct = default) => ChangeAsync(owner, gardenId, garden => objects.Select(draft =>
    {
        var furnishing = Furnishing.Find(draft.Type) ?? throw new DomainException($"Unbekanntes Objekt '{draft.Type}'.");
        return new Item
        {
            Kind = ItemKind.Object, Type = furnishing.Id, Name = furnishing.Name, Points = [At(draft.X, draft.Y)],
            Size = furnishing.Width, Depth = furnishing.Depth, Height = furnishing.Height,
            Rotation = draft.Rotation, Suggested = true,
        };
    }), ct);

    public Task<IReadOnlyList<Guid>> AddGroundAsync(string owner, Guid gardenId, IReadOnlyList<GroundDraft> areas,
        CancellationToken ct = default) => ChangeAsync(owner, gardenId, garden => areas.Select(draft =>
    {
        List<Point> points = [.. draft.Points.Select(p => At(p.X, p.Y))];
        if (Annex.Find(draft.Type) is { } annex)
            return new Item
            {
                Kind = ItemKind.Annex, Type = annex.Id, Name = annex.Name, Points = points, Suggested = true,
                Elevation = annex.Elevation, Height = annex.Height,
            };
        var surface = Surface.Choosable.FirstOrDefault(s => s.Id == draft.Type)
            ?? throw new DomainException($"Unbekannter Bodenbelag '{draft.Type}'.");
        return new Item { Kind = ItemKind.Surface, Type = surface.Id, Name = surface.Name, Height = 0, Suggested = true, Points = points };
    }), ct);

    public Task UpdatePlantAsync(string owner, Guid gardenId, Guid itemId, PlantDraft draft, CancellationToken ct = default) =>
        ChangeAsync(owner, gardenId, garden =>
        {
            var item = garden.Items.FirstOrDefault(i => i.Id == itemId && i.Kind is ItemKind.Plant or ItemKind.Bed)
                ?? throw new DomainException("Diese Pflanze gibt es nicht.");
            if (draft.SpeciesId is { } id && id != item.SpeciesId)
            {
                var species = Species.Find(id) ?? throw new DomainException($"Unbekannte speciesId '{id}'.");
                (item.SpeciesId, item.Name, item.PlantName, item.Care, item.BloomMonths, item.Color) =
                    (species.Id, species.Name, null, null, null, null);
            }
            if (draft is { X: { } x, Y: { } y } && item.Kind == ItemKind.Plant) item.Points = [At(x, y)];
            Apply(item, draft);
            return [];
        }, ct);

    /// <summary>Only suggestions: what the user has accepted is theirs to delete.</summary>
    public Task RemoveSuggestionAsync(string owner, Guid gardenId, Guid itemId, CancellationToken ct = default) =>
        ChangeAsync(owner, gardenId, garden => garden.Items.RemoveAll(i => i.Id == itemId && i.Suggested) > 0
            ? [] : throw new DomainException("Nur Vorschläge lassen sich entfernen."), ct);

    private static Point At(double x, double y) => double.IsFinite(x) && double.IsFinite(y) && Math.Abs(x) < 500 && Math.Abs(y) < 500
        ? new(Math.Round(x, 2), Math.Round(y, 2))
        : throw new DomainException("Die Position liegt außerhalb des Gartens.");

    private static void Apply(Item item, PlantDraft draft)
    {
        if (draft.PlantName?.Trim() is { Length: > 0 and <= 100 } name) (item.PlantName, item.Name) = (name, name);
        if (draft.Diameter is { } d && item.Kind == ItemKind.Plant) item.Size = Math.Clamp(d, 0.1, 15);
        if (draft.Height is { } h) item.Height = Math.Clamp(h, 0.05, 25);
        if (draft.BloomMonths is { } months) item.BloomMonths = [.. months.Where(m => m is >= 1 and <= 12).Distinct()];
        if (draft.BloomColor is { } color)
            item.Color = System.Text.RegularExpressions.Regex.IsMatch(color, "^#[0-9a-fA-F]{6}$")
                ? color : throw new DomainException("Die Farbe muss wie #aabbcc aussehen.");
        if (draft.Care is { } care) item.Care = [.. care];
    }

    private async Task<IReadOnlyList<Guid>> ChangeAsync(string owner, Guid gardenId, Func<Garden, IEnumerable<Item>> change,
        CancellationToken ct)
    {
        await Changing.WaitAsync(ct);
        try
        {
            var garden = await gardens.GetAsync(owner, gardenId, ct) ?? throw new DomainException("Diesen Garten gibt es nicht.");
            List<Item> added = [.. change(garden)];
            garden.Items.AddRange(added);
            garden.SnapGates();
            garden.Revision++;
            garden.Validate();
            await gardens.SaveAsync(owner, garden, ct);
            return [.. added.Select(i => i.Id)];
        }
        finally { Changing.Release(); }
    }
}
