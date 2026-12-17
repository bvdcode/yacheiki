// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Globalization;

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
                "ribbonLabels" => value is "none" or "captions" or "full",
                "scrollSpeed" => int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out int percent)
                    && percent is >= 10 and <= 150 && percent % 5 == 0,
                _ => false,
            };
        }
    }
}
