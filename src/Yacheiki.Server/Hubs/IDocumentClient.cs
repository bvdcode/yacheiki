// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Hubs
{
    public interface IDocumentClient
    {
        Task DocumentChanged(Guid id, long revision, DateTime modified);
        Task CatalogChanged(Guid id);
        Task PresenceChanged(Participant[] members);
        Task CursorMoved(Guid userId, WorkbookCursor cursor);
    }
}
