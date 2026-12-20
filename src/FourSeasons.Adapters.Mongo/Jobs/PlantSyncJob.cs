using System.Diagnostics;
using Hangfire.Console;
using Hangfire.Console.Progress;
using Hangfire.Server;
using FourSeasons.Application.Ports;
using FourSeasons.Application.UseCases;

namespace FourSeasons.Adapters.Mongo.Jobs;

/// <summary>Runs the plant sync and shows its progress in the console of the Hangfire dashboard.</summary>
public sealed class PlantSyncJob(SyncPlants sync)
{
    // Hangfire fills in the context
    public Task ExecuteAsync(PerformContext? context, CancellationToken ct) =>
        sync.ExecuteAsync(context is null ? null : new ConsoleProgress(context), ct);

    private sealed class ConsoleProgress(PerformContext context) : IJobProgress
    {
        private const int LineEvery = 10;
        private readonly IProgressBar _bar = context.WriteProgressBar();
        private readonly Stopwatch _clock = Stopwatch.StartNew();

        public void Report(int done, int total, string message)
        {
            if (done == 0)
            {
                context.WriteLine(message);
                return;
            }
            _bar.SetValue(total == 0 ? 100 : 100.0 * done / total);
            if (done % LineEvery != 0 && done != total) return;

            // the estimate is recalculated from the pace so far, so it follows slow and fast pages
            var left = TimeSpan.FromSeconds(_clock.Elapsed.TotalSeconds / done * (total - done));
            context.WriteLine($"Seite {done} von {total} ({message}), noch etwa {Format(left)}");
        }

        private static string Format(TimeSpan time) =>
            time.TotalHours >= 1 ? $"{(int)time.TotalHours} h {time.Minutes} min"
            : time.TotalMinutes >= 1 ? $"{(int)time.TotalMinutes} min"
            : $"{(int)time.TotalSeconds} s";
    }
}
