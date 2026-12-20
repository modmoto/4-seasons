using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using ModelContextProtocol.AspNetCore.Authentication;
using ModelContextProtocol.Authentication;
using FourSeasons.Contracts;

namespace FourSeasons.Adapters.Rest;

/// <summary>Settings of the identity provider; no secret: the app is a public client with PKCE.</summary>
public sealed class AuthOptions
{
    public string Authority { get; set; } = "";
    public string ClientId { get; set; } = "four-seasons";

    /// <summary>The "aud" our access tokens carry.</summary>
    public string Audience { get; set; } = "four-seasons-api";

    /// <summary>No sign-in: every visitor shares the same gardens and can change them. For the proof of concept.</summary>
    public bool Open { get; set; }

    /// <summary>Public address of the assistant endpoint; also the "aud" of the tokens issued for it.</summary>
    public string AssistantUrl { get; set; } = "http://localhost:5100/mcp";

    public string AssistantScope { get; set; } = "four-seasons-mcp";
}

public static class Auth
{
    /// <summary>Policy: requires the admin role in the access token (API calls).</summary>
    public const string Admin = "admin";

    /// <summary>Policy: premium users and admins; everyone else sees nothing.</summary>
    public const string Member = "member";

    /// <summary>
    /// Requires the admin role in the dashboard cookie: a page like /hangfire is opened by the browser itself,
    /// which sends no access token. The cookie is only given to a signed-in admin.
    /// </summary>
    public const string Dashboard = "dashboard";

    /// <summary>
    /// Members, with a token an AI assistant got for the assistant endpoint only: it opens neither the API nor admin.
    /// </summary>
    public const string Assistant = "assistant";

    private const string AssistantToken = "assistant-token";

    private const string NameClaim = "given_name"; // "name" holds the e-mail address at our provider
    private const string RoleClaim = "role";

    public static IServiceCollection AddAppAuth(this IServiceCollection services, AuthOptions options, bool development)
    {
        services.AddSingleton(options);
        var scheme = options.Open ? OpenAccessHandler.Scheme : JwtBearerDefaults.AuthenticationScheme;
        services.AddAuthentication(scheme)
            .AddScheme<AuthenticationSchemeOptions, OpenAccessHandler>(OpenAccessHandler.Scheme, null)
            .AddJwtBearer(jwt =>
            {
                jwt.Authority = options.Authority;
                jwt.Audience = options.Audience;
                jwt.MapInboundClaims = false;
                // a local identity provider while developing runs without https
                jwt.RequireHttpsMetadata = !(development && options.Authority.StartsWith("http://localhost"));
                jwt.TokenValidationParameters.ValidTypes = ["at+jwt"];
                jwt.TokenValidationParameters.NameClaimType = NameClaim;
                jwt.TokenValidationParameters.RoleClaimType = RoleClaim;
            })
            .AddJwtBearer(AssistantToken, jwt =>
            {
                jwt.Authority = options.Authority;
                jwt.Audience = options.AssistantUrl;
                jwt.MapInboundClaims = false;
                jwt.RequireHttpsMetadata = !(development && options.Authority.StartsWith("http://localhost"));
                jwt.TokenValidationParameters.ValidTypes = ["at+jwt"];
                jwt.TokenValidationParameters.NameClaimType = NameClaim;
                jwt.TokenValidationParameters.RoleClaimType = RoleClaim;
            })
            // answers 401 with the way to the sign-in (RFC 9728), which assistants follow
            .AddMcp(McpAuthenticationDefaults.AuthenticationScheme, "AI assistant", mcp =>
            {
                mcp.ForwardAuthenticate = AssistantToken;
                mcp.ResourceMetadata = new ProtectedResourceMetadata
                {
                    Resource = options.AssistantUrl,
                    AuthorizationServers = { options.Authority },
                    ScopesSupported = [options.AssistantScope, "offline_access"],
                };
            })
            .AddCookie(Dashboard, cookie =>
            {
                cookie.Cookie.Name = "fourseasons.dashboard";
                cookie.Cookie.Path = "/hangfire";
                cookie.Cookie.SameSite = SameSiteMode.Strict;
                cookie.Cookie.SecurePolicy = development ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
                cookie.ExpireTimeSpan = TimeSpan.FromHours(1);
                // not signed in (or no admin): the admin page of the app explains and signs in
                cookie.Events.OnRedirectToLogin = ToAdminPage;
                cookie.Events.OnRedirectToAccessDenied = ToAdminPage;
            });
        services.AddAuthorizationBuilder()
            .AddPolicy(Admin, p => p.RequireRole(Roles.Admin))
            .AddPolicy(Member, p => p.RequireRole(Roles.Members))
            .AddPolicy(Assistant, p => p
                .AddAuthenticationSchemes(options.Open ? OpenAccessHandler.Scheme : McpAuthenticationDefaults.AuthenticationScheme)
                .RequireRole(Roles.Members))
            .AddPolicy(Dashboard, p => p.AddAuthenticationSchemes(Dashboard).RequireRole(Roles.Admin));
        return services;

        static Task ToAdminPage(RedirectContext<CookieAuthenticationOptions> c)
        {
            c.Response.Redirect("/admin");
            return Task.CompletedTask;
        }
    }

    /// <summary>The admin's identity as the dashboard cookie carries it.</summary>
    public static ClaimsPrincipal ForDashboard(ClaimsPrincipal admin) =>
        new(new ClaimsIdentity(admin.Claims.Where(c => c.Type is "sub" or NameClaim or RoleClaim), Dashboard,
            NameClaim, RoleClaim));
}
