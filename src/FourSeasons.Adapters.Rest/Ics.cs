using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using FourSeasons.Domain.Care;

namespace FourSeasons.Adapters.Rest;

/// <summary>The care calendar as iCalendar: all-day entries that return every year, with a reminder at 9:00.</summary>
internal static class Ics
{
    public static string Write(IEnumerable<CareEntry> entries, DateTime now)
    {
        var lines = new List<string>
        {
            "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FourSeasons//Garden care//DE", "CALSCALE:GREGORIAN",
            "X-WR-CALNAME:Gartenpflege", "REFRESH-INTERVAL;VALUE=DURATION:PT12H", "X-PUBLISHED-TTL:PT12H",
        };
        foreach (var e in entries)
        {
            var date = new DateTime(now.Year, e.Month, e.Day);
            var title = Escape(e.Plants > 1 ? $"{e.Title} ({e.Plants}×)" : e.Title);
            // stays the same while plants are added, so calendar apps update instead of duplicating
            var id = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes($"{e.SpeciesId}|{e.Title}|{e.Month}|{e.Day}")))[..32];
            lines.AddRange(
            [
                "BEGIN:VEVENT",
                $"UID:{id}@fourseasons",
                $"DTSTAMP:{now.ToString("yyyyMMdd'T'HHmmss'Z'", CultureInfo.InvariantCulture)}",
                $"DTSTART;VALUE=DATE:{date.ToString("yyyyMMdd", CultureInfo.InvariantCulture)}",
                $"DTEND;VALUE=DATE:{date.AddDays(1).ToString("yyyyMMdd", CultureInfo.InvariantCulture)}",
                "RRULE:FREQ=YEARLY",
                $"SUMMARY:{title}",
                "TRANSP:TRANSPARENT",
                "BEGIN:VALARM", "ACTION:DISPLAY", $"DESCRIPTION:{title}", "TRIGGER:PT9H", "END:VALARM",
                "END:VEVENT",
            ]);
        }
        lines.Add("END:VCALENDAR");
        return string.Concat(lines.SelectMany(Fold).Select(l => l + "\r\n"));
    }

    private static string Escape(string text) => text.Replace("\\", "\\\\").Replace(";", "\\;").Replace(",", "\\,")
        .Replace("\r", "").Replace("\n", "\\n");

    /// <summary>Lines may be 75 bytes long; 36 characters stay below that even if all take two bytes.</summary>
    private static IEnumerable<string> Fold(string line)
    {
        for (var at = 0; at < line.Length; at += 36)
            yield return (at > 0 ? " " : "") + line.Substring(at, Math.Min(36, line.Length - at));
    }
}
