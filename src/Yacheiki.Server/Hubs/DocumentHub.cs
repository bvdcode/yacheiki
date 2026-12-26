// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Yacheiki.Server.Auth;
using Yacheiki.Server.Handlers.Documents;

namespace Yacheiki.Server.Hubs
{
    public class DocumentHub(IMediator mediator, DocumentPresence presence) : Hub<IDocumentClient>
    {
        private static readonly object DocumentKey = new();

        public async Task<bool> JoinDocument(Guid documentId, WorkbookCursor cursor)
        {
            if (!cursor.IsValid || Context.Items.ContainsKey(DocumentKey) || Context.User is null
                || Session.GetUserId(Context.User) is not Guid userId || Session.GetSessionId(Context.User) is not Guid sessionId)
            {
                return false;
            }
            Context.Items[DocumentKey] = documentId;
            bool joined = await mediator.Send(new JoinDocument(documentId, userId, sessionId, Context.ConnectionId, cursor),
                Context.ConnectionAborted);
            if (!joined)
            {
                Context.Items.Remove(DocumentKey);
            }
            return joined;
        }

        public async Task<bool> JoinGuestDocument(Guid documentId, Guid linkId, Guid guestId, WorkbookCursor cursor)
        {
            if (!cursor.IsValid || guestId == Guid.Empty || Context.Items.ContainsKey(DocumentKey))
            {
                return false;
            }
            Context.Items[DocumentKey] = documentId;
            bool joined = await mediator.Send(new JoinGuestDocument(documentId, linkId, guestId, Context.ConnectionId, cursor),
                Context.ConnectionAborted);
            if (!joined)
            {
                Context.Items.Remove(DocumentKey);
            }
            return joined;
        }

        public Task MoveCursor(WorkbookCursor cursor)
        {
            if (cursor.IsValid && Context.Items.TryGetValue(DocumentKey, out object? value) && value is Guid id)
            {
                return presence.MoveAsync(id, Context.ConnectionId, cursor);
            }
            return Task.CompletedTask;
        }

        public override async Task OnDisconnectedAsync(Exception? exception)
        {
            if (Context.Items.TryGetValue(DocumentKey, out object? value) && value is Guid id)
            {
                await presence.LeaveAsync(id, Context.ConnectionId);
            }
            await base.OnDisconnectedAsync(exception);
        }
    }
}
