namespace FourSeasons.Contracts;

public sealed record GardenSummaryDto(Guid Id, string Name, double SquareMetres);

public sealed record CreateGardenDto(string? Address);

public sealed record LocationDto(double Latitude, double Longitude);

public sealed record AddressDto(string Address);

public sealed record ErrorDto(string Message);

/// <summary><paramref name="Open"/>: the server needs no sign-in.</summary>
public sealed record AuthConfigDto(string Authority, string ClientId, IReadOnlyList<string> Scopes, bool Open = false);

public sealed record MeDto(string? Name, bool IsAdmin);
