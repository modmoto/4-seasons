using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MongoDB.Bson.Serialization.Serializers;
using MongoDB.Driver;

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
    }

    public IMongoCollection<GardenDoc> Gardens { get; }

    public IMongoCollection<CalendarLinkDoc> CalendarLinks { get; }

    public Task EnsureIndexesAsync() => Gardens.Indexes.CreateOneAsync(
        new CreateIndexModel<GardenDoc>(Builders<GardenDoc>.IndexKeys.Ascending(d => d.Owner)));
}
