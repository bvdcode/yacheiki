// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.ComponentModel.DataAnnotations;

namespace Yacheiki.Server.Models.Requests
{
    public record InitialAdminInput(
        [Required, RegularExpression("[a-zA-Z0-9._-]{3,64}")] string Username,
        [Required, StringLength(128, MinimumLength = 12)] string Password, string? TimeZone = null);
}
