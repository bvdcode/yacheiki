// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Text.Json;

namespace Yacheiki.Server.Mcp
{
    internal record EngineResult(JsonElement Result, JsonElement Operations, string? Error);
}
