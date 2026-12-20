using System.Security.Cryptography;
using FourSeasons.Application.Ports;
using FourSeasons.Domain.Care;

namespace FourSeasons.Application.UseCases;

public sealed class CalendarFeed(ICalendarLinks links, IGardenRepository gardens)
{
    /// <summary>The user's token; <paramref name="renew"/> makes the old address stop working.</summary>
    public async Task<string> LinkAsync(string owner, bool renew, CancellationToken ct = default)
    {
        if (!renew && await links.TokenOfAsync(owner, ct) is { } existing) return existing;
        var token = Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(24));
        await links.SaveAsync(owner, token, ct);
        return token;
    }

    /// <summary>Care of all the owner's planned gardens; null for an unknown token.</summary>
    public async Task<IReadOnlyList<CareEntry>?> EntriesAsync(string token, CancellationToken ct = default)
    {
        if (await links.OwnerOfAsync(token, ct) is not { } owner) return null;
        return CareCalendar.Of((await gardens.ListAsync(owner, ct)).SelectMany(g => g.Items));
    }
}
