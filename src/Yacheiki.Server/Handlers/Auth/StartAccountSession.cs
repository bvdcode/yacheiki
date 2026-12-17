// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using System.Net;

namespace Yacheiki.Server.Handlers.Auth
{
    internal record StartAccountSession(Guid UserId, SignInMethod Method, IPAddress? Address, string UserAgent,
        DateTime ExpiresAt, Guid? PreviousSessionId) : IRequest<Guid>;

    internal class StartAccountSessionHandler(YacheikiDbContext db) : IRequestHandler<StartAccountSession, Guid>
    {
        public async Task<Guid> Handle(StartAccountSession request, CancellationToken ct)
        {
            if (request.PreviousSessionId is Guid previousId)
            {
                AccountSession? previous = await db.AccountSessions.FindAsync([previousId], ct);
                if (previous?.UserId == request.UserId)
                {
                    previous.End(DateTime.UtcNow);
                }
            }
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
            return session.Id;
        }
    }
}
