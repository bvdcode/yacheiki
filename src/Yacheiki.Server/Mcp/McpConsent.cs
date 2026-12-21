// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Mcp
{
    internal record McpConsent(string Client, string Name, string RedirectUri, string Challenge, string Resource, string Scope, string? State);
}
