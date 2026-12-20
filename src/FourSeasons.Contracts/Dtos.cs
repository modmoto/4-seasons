namespace FourSeasons.Contracts;

public sealed record GardenSummaryDto(Guid Id, string Name, double SquareMetres);

public sealed record CreateGardenDto(string? Address);

public sealed record ErrorDto(string Message);

/// <summary><paramref name="DevUser"/>: a local development server that signs everyone in.</summary>
public sealed record AuthConfigDto(string Authority, string ClientId, IReadOnlyList<string> Scopes, bool DevUser = false);

public sealed record MeDto(string? Name, bool IsAdmin);
