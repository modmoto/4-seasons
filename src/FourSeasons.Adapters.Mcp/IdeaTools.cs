using System.ComponentModel;
using System.Security.Claims;
using ModelContextProtocol;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;
using FourSeasons.Application.UseCases;
using FourSeasons.Domain.Common;

namespace FourSeasons.Adapters.Mcp;

/// <summary>Photos the user took of things they like; the assistant says what is on them.</summary>
[McpServerToolType]
internal sealed class IdeaTools(IdeaBook ideas)
{
    [McpServerTool(Name = "list_ideas", ReadOnly = true), Description(
        "The user's idea photos, newest first, with their notes. recognised=false means nobody has said yet what it shows.")]
    public async Task<object> ListAsync(ClaimsPrincipal user, CancellationToken ct) =>
        (await ideas.ListAsync(Owner(user), ct)).Select(i => new
        {
            i.Id, i.CreatedAt, i.Note, i.Recognised, i.Name, i.SpeciesId, i.ObjectType, i.Color, i.BloomMonths,
        });

    [McpServerTool(Name = "get_idea_photo", ReadOnly = true), Description("The photo of an idea, to look at it.")]
    public async Task<ContentBlock> PhotoAsync(ClaimsPrincipal user, Guid ideaId, CancellationToken ct) =>
        await ideas.PhotoAsync(Owner(user), ideaId, original: false, ct) is { } photo
            ? ImageContentBlock.FromBytes(photo.Bytes, photo.ContentType)
            : throw new McpException("No such idea.");

    [McpServerTool(Name = "describe_idea", Destructive = true), Description(
        "Says what an idea photo shows: name (German), either speciesId or objectType from get_catalog (the closest one; " +
        "a generic species for an unknown plant), color as #aabbcc (bloom or paint) and bloomMonths. Do not change the note.")]
    public async Task<string> DescribeAsync(ClaimsPrincipal user, Guid ideaId, IdeaDraft idea, CancellationToken ct)
    {
        try
        {
            return await ideas.DescribeAsync(Owner(user), ideaId, idea with { Note = null }, ct) is null
                ? throw new McpException("No such idea.") : "Gespeichert.";
        }
        catch (DomainException e) { throw new McpException(e.Message); }
    }

    private static string Owner(ClaimsPrincipal user) =>
        user.FindFirst("sub")?.Value ?? throw new McpException("Not signed in.");
}
