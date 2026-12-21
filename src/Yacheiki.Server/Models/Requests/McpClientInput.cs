// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Text.Json.Serialization;

namespace Yacheiki.Server.Models.Requests
{
    public record McpClientInput(
        [property: JsonPropertyName("client_name")] string? Name,
        [property: JsonPropertyName("redirect_uris")] string[]? RedirectUris);
}
