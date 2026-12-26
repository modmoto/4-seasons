namespace FourSeasons.Contracts;

public sealed record GardenSummaryDto(Guid Id, string Name, double SquareMetres);

public sealed record CreateGardenDto(string? Address);

public sealed record LocationDto(double Latitude, double Longitude);

public sealed record AddressDto(string Address);

public sealed record RevisionDto(int Revision);

public sealed record CalendarLinkRequestDto(bool Renew);

/// <summary>Path of the calendar below the app's address.</summary>
public sealed record CalendarLinkDto(string Path);

public sealed record ErrorDto(string Message);

/// <summary>What the user changes on an idea; null keeps what is there.</summary>
public sealed record IdeaChange(string? Note = null, string? Name = null, string? SpeciesId = null, string? ObjectType = null);

/// <summary><paramref name="Open"/>: the server needs no sign-in.</summary>
public sealed record AuthConfigDto(string Authority, string ClientId, IReadOnlyList<string> Scopes, bool Open = false);

/// <summary>Who runs the app; Phone may be empty.</summary>
public sealed record OperatorDto(string Name, string Street, string City, string Phone, string Email);

public sealed record MeDto(string? Name, bool IsAdmin);
