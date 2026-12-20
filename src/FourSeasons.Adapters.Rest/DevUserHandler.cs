using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace FourSeasons.Adapters.Rest;

/// <summary>Local development without the identity provider; only active as described at <see cref="AuthOptions.DevUser"/>.</summary>
internal sealed class DevUserHandler(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger,
    UrlEncoder encoder, AuthOptions auth) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public new const string Scheme = "dev-user";

    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var user = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim("sub", auth.DevUser), new Claim("given_name", auth.DevUser)], Scheme, "given_name", "role"));
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(user, Scheme)));
    }
}
