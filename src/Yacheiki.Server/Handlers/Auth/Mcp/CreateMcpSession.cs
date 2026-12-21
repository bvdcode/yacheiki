// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using System.Net;
using Yacheiki.Server.Mcp;
using Yacheiki.Server.Proxy;

namespace Yacheiki.Server.Handlers.Auth.Mcp
{
    internal record CreateMcpSession(McpAuthorizationCode Authorization, IPAddress? Address, string UserAgent)
        : IRequest<McpTokenPair?>;

    internal class CreateMcpSessionHandler(YacheikiDbContext db, McpProtocol protocol) : IRequestHandler<CreateMcpSession, McpTokenPair?>
    {
        public async Task<McpTokenPair?> Handle(CreateMcpSession request, CancellationToken ct)
        {
            McpAuthorizationCode code = request.Authorization;
            if (!await db.Users.AnyAsync(user => user.Id == code.UserId && user.McpRevision == code.Revision, ct))
            {
                return null;
            }

            AccountSession session = new()
            {
                UserId = code.UserId,
                Method = SignInMethod.Mcp,
                IpAddress = request.Address is IPAddress address ? TrustedProxyConfiguration.Normalize(address) : null,
                UserAgent = string.IsNullOrWhiteSpace(request.UserAgent)
                    ? null : request.UserAgent[..Math.Min(request.UserAgent.Length, 512)],
                McpClientName = code.Consent.Name,
                McpRefreshTokenId = Guid.NewGuid(),
                ExpiresAt = DateTime.UtcNow + McpProtocol.SessionLifetime,
            };
            db.AccountSessions.Add(session);
            await db.SaveChangesAsync(ct);
            return protocol.Issue(new McpCredential(code.UserId, session.Id, code.Revision, code.Consent.Client,
                code.Consent.Resource, code.Consent.Scope, session.McpRefreshTokenId), session.ExpiresAt);
        }
    }
}
