// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.Extensions.Caching.Memory;
using Microsoft.AspNetCore.WebUtilities;
using System.Security.Cryptography;

namespace Yacheiki.Server.Mcp
{
    public class McpCodeStore : IDisposable
    {
        private readonly MemoryCache _cache = new(new MemoryCacheOptions { SizeLimit = 2048 });
        private readonly Lock _gate = new();

        internal string Add(McpAuthorizationCode code)
        {
            string value = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
            _cache.Set(value, code, new MemoryCacheEntryOptions
            {
                AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(5),
                Size = 1,
            });
            return value;
        }

        internal McpAuthorizationCode? Take(string? value, Func<McpAuthorizationCode, bool> matches)
        {
            if (value?.Length != 43)
            {
                return null;
            }
            lock (_gate)
            {
                if (!_cache.TryGetValue(value, out McpAuthorizationCode? code) || code is null || !matches(code))
                {
                    return null;
                }
                _cache.Remove(value);
                return code;
            }
        }

        public void Dispose() => _cache.Dispose();
    }
}
