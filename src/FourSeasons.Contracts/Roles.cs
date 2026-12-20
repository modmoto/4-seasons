namespace FourSeasons.Contracts;

/// <summary>
/// Roles the identity provider gives in the claim "role". One place for server (policies) and app (what to show).
/// </summary>
public static class Roles
{
    public const string Admin = "admin-four-seasons";
    public const string Premium = "premium-four-seasons";

    /// <summary>Only these may use the gardens: admins count as premium.</summary>
    public static readonly string[] Members = [Premium, Admin];
}
