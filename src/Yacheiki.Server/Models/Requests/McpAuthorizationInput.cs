// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Mvc;

namespace Yacheiki.Server.Models.Requests
{
    public class McpAuthorizationInput
    {
        [FromQuery(Name = "response_type")] public string? ResponseType { get; init; }
        [FromQuery(Name = "client_id")] public string? ClientId { get; init; }
        [FromQuery(Name = "redirect_uri")] public string? RedirectUri { get; init; }
        [FromQuery(Name = "code_challenge")] public string? Challenge { get; init; }
        [FromQuery(Name = "code_challenge_method")] public string? Method { get; init; }
        [FromQuery(Name = "resource")] public string? Resource { get; init; }
        [FromQuery(Name = "scope")] public string? Scope { get; init; }
        [FromQuery(Name = "state")] public string? State { get; init; }
    }
}
