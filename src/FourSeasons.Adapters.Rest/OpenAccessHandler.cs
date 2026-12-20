using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using FourSeasons.Contracts;
using Microsoft.Extensions.Options;

namespace FourSeasons.Adapters.Rest;

/// <summary>Signs every visitor in as one shared user; only active with <see cref="AuthOptions.Open"/>. No admin role.</summary>
internal sealed class OpenAccessHandler(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger,
    UrlEncoder encoder) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public new const string Scheme = "open";

    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var user = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim("sub", "poc"), new Claim("given_name", "Guest"), new Claim("role", Roles.Premium)], Scheme, "given_name", "role"));
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(user, Scheme)));
    }
}
