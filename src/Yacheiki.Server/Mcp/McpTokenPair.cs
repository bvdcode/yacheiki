// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Mcp
{
    internal record McpTokenPair(string AccessToken, string RefreshToken, int ExpiresIn, string Scope);
}
