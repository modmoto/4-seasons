namespace FourSeasons.Web.Services;

/// <summary>What the server said about itself at the start.</summary>
public sealed class ServerMode
{
    /// <summary>A local development server that needs no sign-in.</summary>
    public bool DevUser { get; set; }
}
