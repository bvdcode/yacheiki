// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Mcp
{
    internal record McpAuthorizationCode(Guid UserId, Guid Revision, McpConsent Consent);
}
