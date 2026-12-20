namespace FourSeasons.Web.Services;

/// <summary>What the server said about itself at the start.</summary>
public sealed class ServerMode
{
    /// <summary>The server needs no sign-in.</summary>
    public bool Open { get; set; }
}
