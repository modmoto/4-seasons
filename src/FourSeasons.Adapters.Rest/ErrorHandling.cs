using FourSeasons.Contracts;
using FourSeasons.Domain.Common;

namespace FourSeasons.Adapters.Rest;

internal static class ErrorHandling
{
    public static IApplicationBuilder UseDomainErrors(this IApplicationBuilder app) =>
        app.Use(async (ctx, next) =>
        {
            try { await next(ctx); }
            catch (DomainException e) when (!ctx.Response.HasStarted)
            {
                ctx.Response.StatusCode = StatusCodes.Status400BadRequest;
                await ctx.Response.WriteAsJsonAsync(new ErrorDto(e.Message));
            }
        });
}
