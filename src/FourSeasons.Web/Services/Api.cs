using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Components.Forms;
using FourSeasons.Contracts;
using FourSeasons.Domain.Gardens;
using FourSeasons.Domain.Ideas;
using FourSeasons.Domain.Plants;

namespace FourSeasons.Web.Services;

public sealed class Api(HttpClient http)
{
    public Task<OperatorDto?> OperatorAsync() => http.GetFromJsonAsync<OperatorDto>("api/operator");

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

    public async Task<List<Idea>> IdeasAsync() => await http.GetFromJsonAsync<List<Idea>>("api/ideas/") ?? [];

    public async Task<(Idea? Idea, string? Problem)> AddIdeaAsync(IBrowserFile original, IBrowserFile preview, IBrowserFile thumbnail)
    {
        const long max = 25 * 1024 * 1024;
        using var small = new MemoryStream();
        await using (var stream = thumbnail.OpenReadStream(max)) await stream.CopyToAsync(small);

        using var form = new MultipartFormDataContent();
        foreach (var (name, file) in new[] { ("original", original), ("preview", preview) })
        {
            using var bytes = new MemoryStream();
            await using (var stream = file.OpenReadStream(max)) await stream.CopyToAsync(bytes);
            var content = new ByteArrayContent(bytes.ToArray());
            content.Headers.ContentType = new MediaTypeHeaderValue(file.ContentType);
            form.Add(content, name, name);
        }
        form.Add(new StringContent("data:image/jpeg;base64," + Convert.ToBase64String(small.ToArray())), "thumbnail");

        var response = await http.PostAsync("api/ideas/", form);
        if (response.StatusCode == HttpStatusCode.BadRequest)
            return (null, (await response.Content.ReadFromJsonAsync<ErrorDto>())?.Message);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<Idea>(), null);
    }

    public async Task<Idea> DescribeIdeaAsync(Guid id, IdeaChange change)
    {
        var response = await http.PutAsJsonAsync($"api/ideas/{id}", change);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<Idea>())!;
    }

    /// <summary>The photo as a data URL: an image element cannot send the sign-in along.</summary>
    public async Task<string> IdeaPhotoAsync(Guid id) =>
        "data:image/jpeg;base64," + Convert.ToBase64String(await http.GetByteArrayAsync($"api/ideas/{id}/photo"));

    public async Task DeleteIdeaAsync(Guid id) => (await http.DeleteAsync($"api/ideas/{id}")).EnsureSuccessStatusCode();

    /// <summary>Adds the shop's plants to the catalogue; without them the built-in ones remain.</summary>
    public async Task LoadPlantsAsync()
    {
        try { Species.Import(await http.GetFromJsonAsync<List<Species>>("api/plants") ?? []); }
        catch (Exception) { }
    }

    public Task<MeDto?> MeAsync() => http.GetFromJsonAsync<MeDto>("api/me");

    public async Task RequestSyncAsync() => (await http.PostAsync("api/admin/sync", null)).EnsureSuccessStatusCode();

    public async Task OpenDashboardSessionAsync() =>
        (await http.PostAsync("api/admin/dashboard-session", null)).EnsureSuccessStatusCode();

    public async Task CloseDashboardSessionAsync() =>
        (await http.DeleteAsync("api/dashboard-session")).EnsureSuccessStatusCode();
}
