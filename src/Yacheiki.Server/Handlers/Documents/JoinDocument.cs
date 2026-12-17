// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Hubs;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record JoinDocument(Guid DocumentId, Guid UserId, Guid SessionId, string ConnectionId, WorkbookCursor Cursor)
        : IRequest<bool>;

    internal class JoinDocumentHandler(YacheikiDbContext db, DocumentPresence presence) : IRequestHandler<JoinDocument, bool>
    {
        public async Task<bool> Handle(JoinDocument request, CancellationToken ct)
        {
            presence.Reserve(request.DocumentId, request.ConnectionId, request.UserId, request.SessionId);
            bool joined = false;
            try
            {
                DateTime now = DateTime.UtcNow;
                var account = await db.AccountSessions
                    .Where(s => s.Id == request.SessionId && s.UserId == request.UserId && s.EndedAt == null && s.ExpiresAt > now)
                    .Where(s => db.Documents.ForUser(request.UserId).Any(d => d.Id == request.DocumentId))
                    .Select(s => new
                    {
                        s.User.Username,
                        PictureUrl = db.ExternalIdentities.Where(link => link.UserId == s.UserId &&
                            db.OpenIdProviders.Any(p => p.Issuer == link.Issuer)).Select(link => link.PictureUrl).SingleOrDefault(),
                    })
                    .SingleOrDefaultAsync(ct);
                ct.ThrowIfCancellationRequested();
                joined = account is not null && await presence.ActivateAsync(request.DocumentId, request.ConnectionId,
                    account.Username, account.PictureUrl, request.Cursor);
                return joined;
            }
            finally
            {
                if (!joined)
                {
                    await presence.LeaveAsync(request.DocumentId, request.ConnectionId);
                }
            }
        }
    }
}
