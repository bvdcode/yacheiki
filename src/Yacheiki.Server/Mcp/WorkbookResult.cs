// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Text.Json;

namespace Yacheiki.Server.Mcp
{
    public record WorkbookResult(long Revision, JsonElement Result);
}
