// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Hubs
{
    internal class PresenceConnection(Guid userId, Guid sessionId)
    {
        public Guid UserId { get; } = userId;
        public Guid SessionId { get; } = sessionId;
        public Participant? Participant { get; set; }
        public long Activity { get; set; }
    }
}
