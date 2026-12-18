// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.IO.Compression;
using System.Text.Json;

namespace Yacheiki.Server.Models.Requests
{
    public class CompressedBatch
    {
        private const int PartSize = 1024 * 1024;
        private const int MaxParts = 32;
        internal const int PartLimit = PartSize + 4096;
        internal const int RequestLimit = MaxParts * (PartLimit + 1024);

        [Range(1, PartSize * MaxParts)]
        public int Length { get; init; }

        [Required]
        public List<IFormFile> Parts { get; init; } = [];

        public async Task<BatchInput?> DecodeAsync(CancellationToken ct)
        {
            if (Parts.Count != (Length + PartSize - 1) / PartSize)
            {
                return null;
            }

            byte[] buffer = new byte[Length];
            byte[] extra = new byte[1];
            for (int i = 0; i < Parts.Count; i++)
            {
                IFormFile part = Parts[i];
                if (part.FileName != i.ToString(CultureInfo.InvariantCulture))
                {
                    return null;
                }
                int offset = i * PartSize;
                int size = Math.Min(PartSize, Length - offset);
                await using Stream source = part.OpenReadStream();
                await using GZipStream gzip = new(source, CompressionMode.Decompress);
                await gzip.ReadExactlyAsync(buffer.AsMemory(offset, size), ct);
                if (await gzip.ReadAsync(extra, ct) != 0)
                {
                    return null;
                }
            }
            return JsonSerializer.Deserialize<BatchInput>(buffer, JsonSerializerOptions.Web);
        }
    }
}
