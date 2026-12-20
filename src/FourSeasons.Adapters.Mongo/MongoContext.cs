using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MongoDB.Bson.Serialization.Serializers;
using MongoDB.Driver;
using MongoDB.Driver.GridFS;

namespace FourSeasons.Adapters.Mongo;

public sealed class MongoOptions
{
    public string ConnectionString { get; set; } = "mongodb://localhost:27017";
    public string Database { get; set; } = "fourseasons";
}

internal sealed class MongoContext
{
    static MongoContext() => BsonSerializer.TryRegisterSerializer(new GuidSerializer(GuidRepresentation.Standard));

    public MongoContext(MongoOptions options)
    {
        var db = new MongoClient(options.ConnectionString).GetDatabase(options.Database);
        Gardens = db.GetCollection<GardenDoc>("gardens");
        CalendarLinks = db.GetCollection<CalendarLinkDoc>("calendar_links");
        Ideas = db.GetCollection<IdeaDoc>("ideas");
        Plants = db.GetCollection<PlantDoc>("plants");
        Photos = new GridFSBucket(db, new GridFSBucketOptions { BucketName = "idea_photos" });
    }

    public IMongoCollection<GardenDoc> Gardens { get; }

    public IMongoCollection<CalendarLinkDoc> CalendarLinks { get; }

    public IMongoCollection<IdeaDoc> Ideas { get; }

    public GridFSBucket Photos { get; }

    public IMongoCollection<PlantDoc> Plants { get; }

    public async Task EnsureIndexesAsync()
    {
        await Gardens.Indexes.CreateOneAsync(new CreateIndexModel<GardenDoc>(Builders<GardenDoc>.IndexKeys.Ascending(d => d.Owner)));
        await Ideas.Indexes.CreateOneAsync(new CreateIndexModel<IdeaDoc>(Builders<IdeaDoc>.IndexKeys.Ascending(d => d.Owner)));
    }
}
