// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Mcp;

namespace Yacheiki.Server.Handlers.Auth.Mcp
{
    internal record ReadMcpPrincipal(McpCredential Credential) : IRequest<string?>;

    internal class ReadMcpPrincipalHandler(YacheikiDbContext db) : IRequestHandler<ReadMcpPrincipal, string?>
    {
        public Task<string?> Handle(ReadMcpPrincipal request, CancellationToken ct)
        {
            McpCredential credential = request.Credential;
            DateTime now = DateTime.UtcNow;
            return db.AccountSessions.Where(item => item.Id == credential.SessionId && item.UserId == credential.UserId
                && item.Method == SignInMethod.Mcp && item.User.McpRevision == credential.Revision
                && item.EndedAt == null && item.ExpiresAt > now)
                .Select(item => (string?)item.User.Username).SingleOrDefaultAsync(ct);
        }
    }
}
