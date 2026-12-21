// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Yacheiki.Server.Handlers.Auth.Mcp
{
    internal record SetMcpEnabled(Guid UserId, bool Enabled) : IRequest<bool>;

    internal class SetMcpEnabledHandler(YacheikiDbContext db) : IRequestHandler<SetMcpEnabled, bool>
    {
        public Task<bool> Handle(SetMcpEnabled request, CancellationToken ct)
            => new AccountWriteStrategy(db).ExecuteAsync(token => ApplyAsync(request, token), ct);

        private async Task<bool> ApplyAsync(SetMcpEnabled request, CancellationToken ct)
        {
            db.ChangeTracker.Clear();
            User? user = await db.Users.FindAsync([request.UserId], ct);
            if (user is null)
            {
                return false;
            }
            if (user.McpRevision.HasValue == request.Enabled)
            {
                return true;
            }

            user.McpRevision = request.Enabled ? Guid.NewGuid() : null;
            if (!request.Enabled)
            {
                DateTime now = DateTime.UtcNow;
                List<AccountSession> active = await db.AccountSessions
                    .Where(item => item.UserId == user.Id && item.Method == SignInMethod.Mcp
                        && item.EndedAt == null && item.ExpiresAt > now).ToListAsync(ct);
                foreach (AccountSession session in active)
                {
                    session.End(now);
                }
            }
            await db.SaveChangesAsync(ct);
            return true;
        }
    }
}
