// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.SignalR;

namespace Yacheiki.Server.Hubs
{
    public class DocumentPresence(IHubContext<DocumentHub, IDocumentClient> hub)
    {
        private readonly Lock _gate = new();
        private readonly Dictionary<Guid, Dictionary<string, PresenceConnection>> _rooms = [];
        private long _activity;

        // A revocation during the permission query must also cancel the pending join.
        internal void Reserve(Guid documentId, string connectionId, Guid participantId, Guid? sessionId, Guid? linkId = null)
        {
            lock (_gate)
            {
                if (!_rooms.TryGetValue(documentId, out Dictionary<string, PresenceConnection>? room))
                {
                    room = [];
                    _rooms.Add(documentId, room);
                }
                room.Add(connectionId, new PresenceConnection(participantId, sessionId, linkId));
            }
        }

        internal async Task<bool> ActivateAsync(Guid documentId, string connectionId, string? name, string? pictureUrl, WorkbookCursor cursor)
        {
            Task broadcast;
            lock (_gate)
            {
                if (!_rooms.TryGetValue(documentId, out Dictionary<string, PresenceConnection>? room)
                    || !room.TryGetValue(connectionId, out PresenceConnection? tab))
                {
                    return false;
                }
                Participant[] members = Members(room);
                double hue = members.FirstOrDefault(member => member.Id == tab.ParticipantId)?.Hue ?? NextHue(documentId, members);
                tab.Participant = new Participant(tab.ParticipantId, name, pictureUrl, hue, cursor);
                tab.Activity = ++_activity;
                broadcast = PublishAsync(room);
            }
            await broadcast;
            return true;
        }

        internal Task MoveAsync(Guid documentId, string connectionId, WorkbookCursor cursor)
        {
            lock (_gate)
            {
                if (!_rooms.TryGetValue(documentId, out Dictionary<string, PresenceConnection>? room)
                    || !room.TryGetValue(connectionId, out PresenceConnection? tab) || tab.Participant is not Participant member)
                {
                    return Task.CompletedTask;
                }
                tab.Participant = member with { Cursor = cursor };
                tab.Activity = ++_activity;
                string[] recipients = room.Where(pair => pair.Value.Participant is not null && pair.Value.ParticipantId != tab.ParticipantId)
                    .Select(pair => pair.Key).ToArray();
                return recipients.Length == 0 ? Task.CompletedTask : hub.Clients.Clients(recipients).CursorMoved(tab.ParticipantId, cursor);
            }
        }

        internal Task LeaveAsync(Guid documentId, string connectionId)
            => RemoveAsync(documentId, pair => pair.Key == connectionId);

        internal Task RevokeAsync(Guid documentId, Guid userId)
            => RemoveAsync(documentId, pair => pair.Value.LinkId is null && pair.Value.ParticipantId == userId);

        internal Task RevokeLinkAsync(Guid documentId, Guid linkId)
        {
            lock (_gate)
            {
                if (!_rooms.TryGetValue(documentId, out Dictionary<string, PresenceConnection>? room))
                {
                    return Task.CompletedTask;
                }
                string[] connections = room.Where(pair => pair.Value.LinkId == linkId).Select(pair => pair.Key).ToArray();
                Task removed = RemoveAsync(documentId, pair => pair.Value.LinkId == linkId);
                return connections.Length == 0
                    ? removed
                    : Task.WhenAll(removed, hub.Clients.Clients(connections).CatalogChanged(documentId));
            }
        }

        internal Task PublishGuestRevisionAsync(Guid documentId, long revision, DateTime modified)
            => NotifyGuestsAsync(documentId, clients => clients.DocumentChanged(documentId, revision, modified));

        private Task NotifyGuestsAsync(Guid documentId, Func<IDocumentClient, Task> send)
        {
            lock (_gate)
            {
                if (!_rooms.TryGetValue(documentId, out Dictionary<string, PresenceConnection>? room))
                {
                    return Task.CompletedTask;
                }
                string[] guests = room.Where(pair => pair.Value.LinkId is not null && pair.Value.Participant is not null)
                    .Select(pair => pair.Key).ToArray();
                return guests.Length == 0 ? Task.CompletedTask : send(hub.Clients.Clients(guests));
            }
        }

        internal Task EndSessionAsync(Guid sessionId)
        {
            Guid[] documents;
            lock (_gate)
            {
                documents = _rooms.Keys.ToArray();
            }
            return Task.WhenAll(documents.Select(id => RemoveAsync(id, pair => pair.Value.SessionId == sessionId)));
        }

        internal void Close(Guid documentId)
        {
            lock (_gate)
            {
                _rooms.Remove(documentId);
            }
        }

        private Task RemoveAsync(Guid documentId, Func<KeyValuePair<string, PresenceConnection>, bool> matches)
        {
            lock (_gate)
            {
                if (!_rooms.TryGetValue(documentId, out Dictionary<string, PresenceConnection>? room))
                {
                    return Task.CompletedTask;
                }
                bool changed = false;
                foreach ((string key, PresenceConnection tab) in room.Where(matches).ToArray())
                {
                    room.Remove(key);
                    changed |= tab.Participant is not null;
                }
                if (room.Count == 0)
                {
                    _rooms.Remove(documentId);
                    return Task.CompletedTask;
                }
                return changed ? PublishAsync(room) : Task.CompletedTask;
            }
        }

        private Task PublishAsync(Dictionary<string, PresenceConnection> room)
        {
            string[] recipients = room.Where(pair => pair.Value.Participant is not null).Select(pair => pair.Key).ToArray();
            return recipients.Length == 0 ? Task.CompletedTask : hub.Clients.Clients(recipients).PresenceChanged(Members(room));
        }

        private static Participant[] Members(Dictionary<string, PresenceConnection> room)
            => room.Values.Where(tab => tab.Participant is not null).GroupBy(tab => tab.ParticipantId)
                .Select(tabs => tabs.MaxBy(tab => tab.Activity)!.Participant!).ToArray();

        private static double NextHue(Guid documentId, Participant[] members)
        {
            const double goldenAngle = 137.508;
            double offset = (uint)HashCode.Combine(documentId) % 360;
            HashSet<double> assigned = members.Select(member => member.Hue).ToHashSet();
            for (int index = 0; ; index++)
            {
                double hue = (offset + index * goldenAngle) % 360;
                if (!assigned.Contains(hue))
                {
                    return hue;
                }
            }
        }
    }
}
