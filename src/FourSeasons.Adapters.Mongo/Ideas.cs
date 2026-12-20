using MongoDB.Driver;
using MongoDB.Driver.GridFS;
using FourSeasons.Application.Ports;
using FourSeasons.Domain.Ideas;

namespace FourSeasons.Adapters.Mongo;

internal sealed class IdeaDoc
{
    public Guid Id { get; set; }
    public string Owner { get; set; } = "";
    public Idea Idea { get; set; } = new();
}

// the photos go into GridFS: an original can be larger than a document may be
internal sealed class IdeaStore(MongoContext context) : IIdeaStore
{
    public async Task<IReadOnlyList<Idea>> ListAsync(string owner, CancellationToken ct = default) =>
        [.. (await context.Ideas.Find(d => d.Owner == owner).ToListAsync(ct)).Select(d => d.Idea).OrderByDescending(i => i.CreatedAt)];

    public async Task<Idea?> GetAsync(string owner, Guid id, CancellationToken ct = default) =>
        (await context.Ideas.Find(d => d.Id == id && d.Owner == owner).FirstOrDefaultAsync(ct))?.Idea;

    public Task SaveAsync(string owner, Idea idea, CancellationToken ct = default) =>
        context.Ideas.ReplaceOneAsync(d => d.Id == idea.Id && d.Owner == owner,
            new IdeaDoc { Id = idea.Id, Owner = owner, Idea = idea }, cancellationToken: ct);

    public async Task AddAsync(string owner, Idea idea, Photo original, Photo preview, CancellationToken ct = default)
    {
        await UploadAsync(idea.Id, true, original, ct);
        await UploadAsync(idea.Id, false, preview, ct);
        await context.Ideas.InsertOneAsync(new IdeaDoc { Id = idea.Id, Owner = owner, Idea = idea }, cancellationToken: ct);
    }

    public async Task<Photo?> PhotoAsync(string owner, Guid id, bool original, CancellationToken ct = default)
    {
        if (await GetAsync(owner, id, ct) is null) return null;
        var name = NameOf(id, original);
        var file = await (await context.Photos.FindAsync(Builders<GridFSFileInfo>.Filter.Eq(f => f.Filename, name), cancellationToken: ct))
            .FirstOrDefaultAsync(ct);
        return file is null ? null
            : new(await context.Photos.DownloadAsBytesAsync(file.Id, cancellationToken: ct), file.Metadata["contentType"].AsString);
    }

    public async Task DeleteAsync(string owner, Guid id, CancellationToken ct = default)
    {
        if ((await context.Ideas.DeleteOneAsync(d => d.Id == id && d.Owner == owner, ct)).DeletedCount == 0) return;
        foreach (var original in new[] { true, false })
        {
            var files = await context.Photos.FindAsync(Builders<GridFSFileInfo>.Filter.Eq(f => f.Filename, NameOf(id, original)),
                cancellationToken: ct);
            foreach (var file in await files.ToListAsync(ct)) await context.Photos.DeleteAsync(file.Id, ct);
        }
    }

    private Task UploadAsync(Guid id, bool original, Photo photo, CancellationToken ct) =>
        context.Photos.UploadFromBytesAsync(NameOf(id, original), photo.Bytes,
            new GridFSUploadOptions { Metadata = new("contentType", photo.ContentType) }, ct);

    private static string NameOf(Guid id, bool original) => $"{id:N}/{(original ? "original" : "preview")}";
}
