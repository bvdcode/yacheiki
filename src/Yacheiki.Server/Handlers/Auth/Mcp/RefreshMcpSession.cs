// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Mcp;

namespace Yacheiki.Server.Handlers.Auth.Mcp
{
    internal record RefreshMcpSession(McpCredential Credential) : IRequest<McpTokenPair?>;

    internal class RefreshMcpSessionHandler(YacheikiDbContext db, McpProtocol protocol, ILogger<RefreshMcpSessionHandler> logger)
        : IRequestHandler<RefreshMcpSession, McpTokenPair?>
    {
        public async Task<McpTokenPair?> Handle(RefreshMcpSession request, CancellationToken ct)
        {
            McpCredential credential = request.Credential;
            DateTime now = DateTime.UtcNow;
            AccountSession? session = await db.AccountSessions.SingleOrDefaultAsync(item =>
                item.Id == credential.SessionId && item.UserId == credential.UserId && item.Method == SignInMethod.Mcp
                && item.User.McpRevision == credential.Revision && item.EndedAt == null && item.ExpiresAt > now, ct);
            if (session is null || credential.RefreshId is null || session.McpRefreshTokenId != credential.RefreshId)
            {
                return null;
            }

            session.McpRefreshTokenId = Guid.NewGuid();
            session.ExpiresAt = now + McpProtocol.SessionLifetime;
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                logger.LogDebug("Rejected a concurrent MCP token refresh.");
                return null;
            }
            return protocol.Issue(credential with { RefreshId = session.McpRefreshTokenId }, session.ExpiresAt);
        }
    }
}
