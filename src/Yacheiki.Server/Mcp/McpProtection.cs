// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.DataProtection;
using System.Security.Cryptography;
using System.Text.Json;

namespace Yacheiki.Server.Mcp
{
    public class McpProtection(IDataProtectionProvider provider, ILogger<McpProtection> logger)
    {
        public string Protect<T>(string purpose, T value, TimeSpan? lifetime = null)
        {
            IDataProtector protector = provider.CreateProtector("Yacheiki.Mcp", purpose);
            string json = JsonSerializer.Serialize(value);
            return lifetime is TimeSpan expires ? protector.ToTimeLimitedDataProtector().Protect(json, expires) : protector.Protect(json);
        }

        public T? Read<T>(string purpose, string? value, bool expires = false) where T : class
        {
            if (string.IsNullOrWhiteSpace(value) || value.Length > 8192)
            {
                return null;
            }
            IDataProtector protector = provider.CreateProtector("Yacheiki.Mcp", purpose);
            try
            {
                string json = expires ? protector.ToTimeLimitedDataProtector().Unprotect(value) : protector.Unprotect(value);
                return JsonSerializer.Deserialize<T>(json);
            }
            catch (Exception exception) when (exception is CryptographicException or JsonException or FormatException)
            {
                logger.LogDebug("Rejected invalid MCP {Purpose} data ({ErrorType}).", purpose, exception.GetType().Name);
                return null;
            }
        }
    }
}
