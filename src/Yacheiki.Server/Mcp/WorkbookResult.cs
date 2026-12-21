// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Mcp
{
    public record WorkbookResult<T>(long Revision, T Result);
}
