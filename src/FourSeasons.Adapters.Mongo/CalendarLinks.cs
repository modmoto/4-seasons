using MongoDB.Driver;
using FourSeasons.Application.Ports;

namespace FourSeasons.Adapters.Mongo;

internal sealed class CalendarLinkDoc
{
    public string Id { get; set; } = ""; // the owner
    public string Token { get; set; } = "";
}

internal sealed class CalendarLinks(MongoContext context) : ICalendarLinks
{
    public async Task<string?> TokenOfAsync(string owner, CancellationToken ct = default) =>
        (await context.CalendarLinks.Find(d => d.Id == owner).FirstOrDefaultAsync(ct))?.Token;

    public Task SaveAsync(string owner, string token, CancellationToken ct = default) =>
        context.CalendarLinks.ReplaceOneAsync(d => d.Id == owner, new CalendarLinkDoc { Id = owner, Token = token },
            new ReplaceOptions { IsUpsert = true }, ct);

    public async Task<string?> OwnerOfAsync(string token, CancellationToken ct = default) =>
        (await context.CalendarLinks.Find(d => d.Token == token).FirstOrDefaultAsync(ct))?.Id;
}
