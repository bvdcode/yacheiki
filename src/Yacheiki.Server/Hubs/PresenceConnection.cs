// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Hubs
{
    internal class PresenceConnection(Guid participantId, Guid? sessionId, Guid? linkId)
    {
        public Guid ParticipantId { get; } = participantId;
        public Guid? SessionId { get; } = sessionId;
        public Guid? LinkId { get; } = linkId;
        public Participant? Participant { get; set; }
        public long Activity { get; set; }
    }
}
