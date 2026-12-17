// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Hubs;

namespace Yacheiki.Server.Handlers.Auth
{
    internal record EndAccountSession(Guid UserId, Guid Id, SignInMethod? Method = null) : IRequest<bool>;

    internal class EndAccountSessionHandler(YacheikiDbContext db, DocumentPresence presence) : IRequestHandler<EndAccountSession, bool>
    {
        public async Task<bool> Handle(EndAccountSession request, CancellationToken ct)
        {
            AccountSession? session = await db.AccountSessions.SingleOrDefaultAsync(item =>
                item.UserId == request.UserId && item.Id == request.Id
                && (request.Method == null || item.Method == request.Method), ct);
            if (session is null)
            {
                return false;
            }
            session.End(DateTime.UtcNow);
            await db.SaveChangesAsync(ct);
            await presence.EndSessionAsync(session.Id);
            return true;
        }
    }
}
