using System.Text.RegularExpressions;
using FourSeasons.Domain.Catalog;
using FourSeasons.Domain.Common;
using FourSeasons.Domain.Gardens;
using FourSeasons.Domain.Plants;

namespace FourSeasons.Domain.Ideas;

/// <summary>A photo taken somewhere of something the user would like in the garden.</summary>
public sealed class Idea
{
    public const int MaxPerUser = 1000;
    private const int MaxNote = 1000, MaxName = 100, MaxThumbnail = 200_000;

    public Guid Id { get; set; } = Guid.NewGuid();
    public DateTime CreatedAt { get; set; }
    public string Note { get; set; } = "";

    /// <summary>A small picture as a data URL, for lists.</summary>
    public string Thumbnail { get; set; } = "";

    public string? Name { get; set; }
    public string? SpeciesId { get; set; }
    public string? ObjectType { get; set; }
    public string? Color { get; set; }
    public int[]? BloomMonths { get; set; }

    /// <summary>Known well enough to be placed in a garden.</summary>
    public bool Recognised => SpeciesId is not null || ObjectType is not null;

    /// <summary>Null keeps what is there; a species and an object type replace each other.</summary>
    public void Describe(string? note = null, string? name = null, string? speciesId = null, string? objectType = null,
        string? color = null, int[]? bloomMonths = null)
    {
        if (speciesId is { Length: > 0 })
        {
            if (Species.Find(speciesId) is null) throw new DomainException($"Unbekannte speciesId '{speciesId}'.");
            if (speciesId != SpeciesId) (SpeciesId, ObjectType, Color, BloomMonths) = (speciesId, null, null, null);
        }
        if (objectType is { Length: > 0 })
        {
            if (Furnishing.Find(objectType) is null) throw new DomainException($"Unbekanntes Objekt '{objectType}'.");
            if (objectType != ObjectType) (ObjectType, SpeciesId, Color, BloomMonths) = (objectType, null, null, null);
        }
        // an empty choice takes the recognition back
        if (speciesId is "" || objectType is "") (SpeciesId, ObjectType, Color, BloomMonths) = (null, null, null, null);
        if (note is not null) Note = Shortened(note, MaxNote);
        if (name is not null) Name = Shortened(name, MaxName) is { Length: > 0 } n ? n : null;
        if (color is not null)
            Color = Regex.IsMatch(color, "^#[0-9a-fA-F]{6}$") ? color : throw new DomainException("Die Farbe muss wie #aabbcc aussehen.");
        if (bloomMonths is not null) BloomMonths = [.. bloomMonths.Where(m => m is >= 1 and <= 12).Distinct()];
    }

    /// <summary>Gives a new item of the plan the look of what was photographed.</summary>
    public void ApplyTo(Item item)
    {
        if (Name is not null)
        {
            item.Name = Name;
            if (item.Kind is ItemKind.Plant or ItemKind.Bed) item.PlantName = Name;
        }
        if (Color is not null) item.Color = Color;
        if (BloomMonths is not null && item.Kind is ItemKind.Plant or ItemKind.Bed) item.BloomMonths = [.. BloomMonths];
    }

    public void Validate()
    {
        if (Thumbnail.Length > MaxThumbnail || Thumbnail.Length > 0 && !Thumbnail.StartsWith("data:image/jpeg;base64,", StringComparison.Ordinal))
            throw new DomainException("Das Vorschaubild ist ungültig.");
    }

    private static string Shortened(string text, int max) => text.Trim() is var t && t.Length > max ? t[..max] : t;
}
