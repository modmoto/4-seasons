using FourSeasons.Application.Ports;
using FourSeasons.Domain.Gardens;

namespace FourSeasons.Application.UseCases;

public sealed class RequestSurroundingsRefresh(ISyncQueue queue)
{
    public void Execute() => queue.RequestSurroundingsRefresh();
}

public sealed class RequestPlantSync(ISyncQueue queue)
{
    public void Execute() => queue.RequestPlantSync();
}

/// <summary>Runs in the sync process: neighbour buildings and streets follow the cadastre, the own plot stays.</summary>
public sealed class RefreshSurroundings(ICadastre cadastre, IGardenRepository gardens)
{
    public async Task ExecuteAsync(CancellationToken ct = default)
    {
        foreach (var (owner, garden) in await gardens.AllAsync(ct))
        {
            var survey = await cadastre.SurveyAsync(garden.Origin, ct);
            if (survey.Buildings.Count == 0) continue;
            // read again: the user may have saved while the cadastre answered
            if (await gardens.GetAsync(owner, garden.Id, ct) is not { } current) continue;
            current.ReplaceSurroundings(SurveyMapping.Items(current.Origin, survey, current.Boundary));
            await gardens.SaveAsync(owner, current, ct);
        }
    }
}
