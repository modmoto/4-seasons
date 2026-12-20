using System.Buffers.Binary;
using System.IO.Compression;

namespace FourSeasons.Adapters.Geodata;

/// <summary>Just enough PNG to read a map picture: 8 bits per channel, not interlaced; returns RGB.</summary>
internal static class Png
{
    public static (int Width, int Height, byte[] Rgb) Decode(byte[] file)
    {
        int width = 0, height = 0, type = -1;
        byte[] palette = [];
        using var data = new MemoryStream();
        for (var at = 8; at + 8 <= file.Length;)
        {
            var length = BinaryPrimitives.ReadInt32BigEndian(file.AsSpan(at));
            if (length < 0 || at + 12L + length > file.Length) throw new InvalidDataException("Broken PNG.");
            var chunk = System.Text.Encoding.ASCII.GetString(file, at + 4, 4);
            var body = file.AsSpan(at + 8, length);
            if (chunk == "IHDR")
            {
                width = BinaryPrimitives.ReadInt32BigEndian(body);
                height = BinaryPrimitives.ReadInt32BigEndian(body[4..]);
                if (body[8] != 8 || body[12] != 0) throw new InvalidDataException("Unsupported PNG.");
                type = body[9];
            }
            else if (chunk == "PLTE") palette = body.ToArray();
            else if (chunk == "IDAT") data.Write(body);
            at += 12 + length;
        }
        var channels = type switch { 0 or 3 => 1, 2 => 3, 4 => 2, 6 => 4, _ => throw new InvalidDataException("Unsupported PNG.") };
        if (width is < 1 or > 4000 || height is < 1 or > 4000) throw new InvalidDataException("Unsupported PNG size.");

        data.Position = 0;
        using var inflate = new ZLibStream(data, CompressionMode.Decompress);
        var stride = width * channels;
        var rgb = new byte[width * height * 3];
        byte[] line = new byte[stride], above = new byte[stride];
        for (var y = 0; y < height; y++)
        {
            var filter = inflate.ReadByte();
            inflate.ReadExactly(line);
            for (var i = 0; i < stride; i++)
            {
                int a = i >= channels ? line[i - channels] : 0, b = above[i], c = i >= channels ? above[i - channels] : 0;
                line[i] += (byte)(filter switch
                {
                    1 => a,
                    2 => b,
                    3 => (a + b) / 2,
                    4 => Paeth(a, b, c),
                    _ => 0,
                });
            }
            for (var x = 0; x < width; x++)
            {
                var source = type == 3 ? palette.AsSpan(line[x] * 3, 3) : line.AsSpan(x * channels, channels);
                var target = rgb.AsSpan((y * width + x) * 3, 3);
                if (source.Length >= 3) source[..3].CopyTo(target);
                else target.Fill(source[0]);
            }
            (line, above) = (above, line);
        }
        return (width, height, rgb);
    }

    private static int Paeth(int a, int b, int c)
    {
        int p = a + b - c, pa = Math.Abs(p - a), pb = Math.Abs(p - b), pc = Math.Abs(p - c);
        return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
    }
}
