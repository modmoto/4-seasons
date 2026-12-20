namespace FourSeasons.Application.Ports;

/// <summary>Where a long job reports how far it is.</summary>
public interface IJobProgress
{
    void Report(int done, int total, string message);
}
