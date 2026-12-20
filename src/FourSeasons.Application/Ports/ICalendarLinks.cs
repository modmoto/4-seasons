namespace FourSeasons.Application.Ports;

/// <summary>The secret token in a user's calendar address: a calendar app cannot sign in.</summary>
public interface ICalendarLinks
{
    Task<string?> TokenOfAsync(string owner, CancellationToken ct = default);
    Task SaveAsync(string owner, string token, CancellationToken ct = default);
    Task<string?> OwnerOfAsync(string token, CancellationToken ct = default);
}
