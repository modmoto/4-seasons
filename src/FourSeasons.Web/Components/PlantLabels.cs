using FourSeasons.Domain.Plants;

namespace FourSeasons.Web.Components;

public static class PlantLabels
{
    /// <summary>The groups of the plant menu, in this order.</summary>
    public static readonly PlantShape[] Groups =
    [
        PlantShape.Perennial, PlantShape.Bulb, PlantShape.GroundCover, PlantShape.Herb, PlantShape.Grass,
        PlantShape.Climber, PlantShape.Shrub, PlantShape.Tree, PlantShape.Conifer,
    ];

    public static string Shape(PlantShape shape) => shape switch
    {
        PlantShape.Tree => "Bäume",
        PlantShape.Conifer => "Nadelbäume",
        PlantShape.Shrub => "Sträucher",
        PlantShape.Perennial => "Blumen",
        PlantShape.Bulb => "Zwiebelblumen",
        PlantShape.Grass => "Gräser",
        PlantShape.Climber => "Kletterpflanzen",
        PlantShape.Herb => "Kräuter",
        _ => "Bodendecker",
    };
}
