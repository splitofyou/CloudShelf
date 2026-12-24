namespace CloudShelf.Api.Options;

public sealed class JwtOptions
{
    public string Issuer { get; set; } = "CloudShelf";
    public string Audience { get; set; } = "CloudShelf.Web";
    public string Key { get; set; } = string.Empty;
    public int LifetimeHours { get; set; } = 12;
}
