// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Models
{
    internal static class UserPreferences
    {
        public static bool IsValid(string key, string value)
        {
            return key switch
            {
                "timeZone" => value.Length <= 128 && (value == "UTC"
                    || TimeZoneInfo.TryFindSystemTimeZoneById(value, out TimeZoneInfo? zone) && zone.HasIanaId),
                "language" => value is "auto" or "en" or "ru",
                _ => false,
            };
        }
    }
}
