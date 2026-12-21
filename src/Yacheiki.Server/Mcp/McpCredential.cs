// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Mcp
{
    internal record McpCredential(Guid UserId, Guid SessionId, Guid Revision, string Client, string Resource, string Scope, Guid? RefreshId);
}
