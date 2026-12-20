using System.Net;
using System.Net.Http.Json;
using FourSeasons.Contracts;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Web.Services;

public sealed class Api(HttpClient http)
{
    public async Task<IReadOnlyList<GardenSummaryDto>> GardensAsync() =>
        await http.GetFromJsonAsync<List<GardenSummaryDto>>("api/gardens/") ?? [];

    public Task<Garden?> GardenAsync(Guid id) => http.GetFromJsonAsync<Garden>($"api/gardens/{id}");

    /// <summary>The new garden, or the reason the server gave for not creating it.</summary>
    public async Task<(Garden? Garden, string? Problem)> CreateGardenAsync(string address)
    {
        var response = await http.PostAsJsonAsync("api/gardens/", new CreateGardenDto(address));
        if (response.StatusCode == HttpStatusCode.BadRequest)
            return (null, (await response.Content.ReadFromJsonAsync<ErrorDto>())?.Message);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<Garden>(), null);
    }

    public async Task<(string? Address, string? Problem)> AddressAtAsync(LocationDto location)
    {
        var response = await http.PostAsJsonAsync("api/gardens/address", location);
        if (response.StatusCode == HttpStatusCode.BadRequest)
            return (null, (await response.Content.ReadFromJsonAsync<ErrorDto>())?.Message);
        response.EnsureSuccessStatusCode();
        return ((await response.Content.ReadFromJsonAsync<AddressDto>())?.Address, null);
    }

    public async Task<(List<Item>? Items, string? Problem)> DetectAsync(Garden garden)
    {
        var response = await http.PostAsJsonAsync("api/gardens/detect", garden);
        if (response.StatusCode == HttpStatusCode.BadRequest)
            return (null, (await response.Content.ReadFromJsonAsync<ErrorDto>())?.Message);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<List<Item>>(), null);
    }

    public async Task<string> CalendarPathAsync(bool renew)
    {
        var response = await http.PostAsJsonAsync("api/calendar/link", new CalendarLinkRequestDto(renew));
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<CalendarLinkDto>())!.Path;
    }

    /// <summary>False when the garden was changed elsewhere and has to be loaded again.</summary>
    public async Task<bool> SaveGardenAsync(Garden garden)
    {
        var response = await http.PutAsJsonAsync($"api/gardens/{garden.Id}", garden);
        if (response.StatusCode == System.Net.HttpStatusCode.Conflict) return false;
        response.EnsureSuccessStatusCode();
        garden.Revision = (await response.Content.ReadFromJsonAsync<RevisionDto>())!.Revision;
        return true;
    }

    public async Task DeleteGardenAsync(Guid id) =>
        (await http.DeleteAsync($"api/gardens/{id}")).EnsureSuccessStatusCode();

    public Task<MeDto?> MeAsync() => http.GetFromJsonAsync<MeDto>("api/me");

    public async Task RequestSyncAsync() => (await http.PostAsync("api/admin/sync", null)).EnsureSuccessStatusCode();

    public async Task OpenDashboardSessionAsync() =>
        (await http.PostAsync("api/admin/dashboard-session", null)).EnsureSuccessStatusCode();

    public async Task CloseDashboardSessionAsync() =>
        (await http.DeleteAsync("api/dashboard-session")).EnsureSuccessStatusCode();
}
