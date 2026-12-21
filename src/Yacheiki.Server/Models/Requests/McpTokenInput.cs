// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Mvc;

namespace Yacheiki.Server.Models.Requests
{
    public class McpTokenInput
    {
        [FromForm(Name = "grant_type")] public string? GrantType { get; init; }
        [FromForm(Name = "client_id")] public string? ClientId { get; init; }
        [FromForm(Name = "redirect_uri")] public string? RedirectUri { get; init; }
        [FromForm(Name = "code")] public string? Code { get; init; }
        [FromForm(Name = "code_verifier")] public string? Verifier { get; init; }
        [FromForm(Name = "refresh_token")] public string? RefreshToken { get; init; }
        [FromForm(Name = "resource")] public string? Resource { get; init; }
        [FromForm(Name = "scope")] public string? Scope { get; init; }
    }
}
