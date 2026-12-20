using FourSeasons.Domain.Catalog;
using FourSeasons.Domain.Gardens;
using FourSeasons.Domain.Plants;

namespace FourSeasons.Web.Services;

/// <summary>What the 2D and 3D views draw: the garden as it looks in one month.</summary>
public sealed record Scene(IReadOnlyList<Point> Boundary, IReadOnlyList<SceneItem> Items, int Month, bool Night,
    Aerial? Aerial, Guid? Selected, IReadOnlyList<Guid> Marked, bool Drawing, bool Placing, bool ReadOnly, string Fence, Relief? Relief, int? Opening)
{
    public static Scene Of(Garden garden, bool before, int month, bool night, bool aerial, IReadOnlyList<Guid> selection, bool drawing,
        bool placing, int? opening) => new(
        garden.Boundary, [.. (before ? garden.Before : garden.Items).Select(i => SceneItem.Of(i, month, Polygon.Centre(garden.Boundary)))], month, night,
        aerial ? Aerial.Around(garden) : null,
        selection.Count == 1 ? selection[0] : null, selection.Count > 1 ? selection : [], drawing, placing, before,
        before ? garden.BeforeVariant?.Fence ?? garden.Fence : garden.Fence,
        Terrain.Of([.. before ? garden.Before : garden.Items]), opening);
}

public sealed record SceneItem(Guid Id, string Kind, string Name, IReadOnlyList<Point> Points, double Height,
    double Size, double Depth, double Rotation, string? Type, string? Shape, string? Leaf, string? Bloom, string? Color,
    bool Round, bool Hidden, bool Suggested, double Elevation, bool Gate, bool Open, IReadOnlyList<Opening>? Openings, string? Flower)
{
    public static SceneItem Of(Item item, int month, Point garden)
    {
        var species = Species.Find(item.SpeciesId);
        var look = species?.In(month, item.BloomMonths, item.Color);
        var furnishing = Furnishing.Find(item.Type);
        var color = item.Kind switch
        {
            ItemKind.Surface => Surface.Find(item.Type).Color,
            ItemKind.Object => item.Color ?? furnishing?.Color,
            ItemKind.Annex => item.Color ?? Annex.Find(item.Type)?.Color,
            _ => item.Color,
        };
        return new(item.Id, item.Kind.ToString(), item.Name, item.Points, item.Height, item.Size, item.Depth,
            item.Rotation, item.Type, species is null ? null : (species.Shape == PlantShape.Herb ? PlantShape.Perennial : species.Shape).ToString(), look?.Leaf,
            item.Kind == ItemKind.Light ? item.Color : look?.Bloom, color, furnishing?.Round ?? false,
            look?.Hidden ?? false, item.Suggested, item.Elevation,
            item.Kind == ItemKind.Object && furnishing?.Gate == true, item.Open,
            Facade.Editable(item) || item.Kind == ItemKind.NeighbourBuilding ? Facade.Of(item, garden) : null,
            species?.Flower?.ToString());
    }
}

/// <summary>The official aerial photo of the LGL around the plot, placed in garden metres.</summary>
public sealed record Aerial(string Url, double X, double Y, double Width, double Height)
{
    public static Aerial Around(Garden garden)
    {
        var centre = Polygon.Centre(garden.Boundary);
        const double reach = 50;
        var low = garden.Origin.ToGeo(new(centre.X - reach, centre.Y - reach));
        var high = garden.Origin.ToGeo(new(centre.X + reach, centre.Y + reach));
        var url = FormattableString.Invariant(
            $"https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=IMAGES_DOP_20_RGB&STYLES=&CRS=EPSG:4326&BBOX={low.Latitude},{low.Longitude},{high.Latitude},{high.Longitude}&WIDTH=1000&HEIGHT=1000&FORMAT=image/png");
        return new(url, centre.X - reach, centre.Y - reach, 2 * reach, 2 * reach);
    }
}
