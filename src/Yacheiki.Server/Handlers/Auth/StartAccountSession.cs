// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using System.Net;
using Yacheiki.Server.Hubs;

namespace Yacheiki.Server.Handlers.Auth
{
    internal record StartAccountSession(Guid UserId, SignInMethod Method, IPAddress? Address, string UserAgent,
        DateTime ExpiresAt, Guid? PreviousSessionId) : IRequest<Guid>;

    internal class StartAccountSessionHandler(YacheikiDbContext db, DocumentPresence presence) : IRequestHandler<StartAccountSession, Guid>
    {
        public async Task<Guid> Handle(StartAccountSession request, CancellationToken ct)
        {
            AccountSession? previous = request.PreviousSessionId is Guid previousId
                ? await db.AccountSessions.SingleOrDefaultAsync(s => s.Id == previousId && s.UserId == request.UserId, ct)
                : null;
            previous?.End(DateTime.UtcNow);
            AccountSession session = new()
            {
                UserId = request.UserId,
                Method = request.Method,
                IpAddress = request.Address?.IsIPv4MappedToIPv6 == true ? request.Address.MapToIPv4() : request.Address,
                UserAgent = string.IsNullOrWhiteSpace(request.UserAgent) ? null
                    : request.UserAgent[..Math.Min(request.UserAgent.Length, 512)],
                ExpiresAt = request.ExpiresAt,
            };
            db.AccountSessions.Add(session);
            await db.SaveChangesAsync(ct);
            if (previous is not null)
            {
                await presence.EndSessionAsync(previous.Id);
            }
            return session.Id;
        }
    }
}
