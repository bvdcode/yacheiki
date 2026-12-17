// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Yacheiki.Server.Handlers.Auth
{
    internal record RenewAccountSession(Guid UserId, Guid Id, DateTime ExpiresAt) : IRequest<bool>;

    internal class RenewAccountSessionHandler(YacheikiDbContext db) : IRequestHandler<RenewAccountSession, bool>
    {
        public async Task<bool> Handle(RenewAccountSession request, CancellationToken ct)
        {
            AccountSession? session = await db.AccountSessions.SingleOrDefaultAsync(item =>
                item.UserId == request.UserId && item.Id == request.Id && item.EndedAt == null, ct);
            if (session is null)
            {
                return false;
            }
            if (session.ExpiresAt < request.ExpiresAt)
            {
                session.ExpiresAt = request.ExpiresAt;
                await db.SaveChangesAsync(ct);
            }
            return true;
        }
    }
}
