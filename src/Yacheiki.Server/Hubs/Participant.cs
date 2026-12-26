// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Hubs
{
    public record Participant(Guid Id, string? Name, string? PictureUrl, double Hue, WorkbookCursor Cursor);
}
