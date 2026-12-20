using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;

namespace FourSeasons.Adapters.Mcp;

public static class DependencyInjection
{
    public static IServiceCollection AddAssistantAccess(this IServiceCollection services)
    {
        services.AddMcpServer()
            .WithHttpTransport(http => http.Stateless = true)
            .WithTools<GardenTools>()
            .WithTools<IdeaTools>();
        return services;
    }

    public static IEndpointConventionBuilder MapAssistantAccess(this IEndpointRouteBuilder app, string path) =>
        app.MapMcp(path);
}
