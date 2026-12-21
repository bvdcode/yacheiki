// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;

namespace Yacheiki.Server.Handlers.Auth.Mcp
{
    internal record ReadMcpRevision(Guid UserId) : IRequest<Guid?>;

    internal class ReadMcpRevisionHandler(YacheikiDbContext db) : IRequestHandler<ReadMcpRevision, Guid?>
    {
        public Task<Guid?> Handle(ReadMcpRevision request, CancellationToken ct) => db.Users
            .Where(user => user.Id == request.UserId).Select(user => user.McpRevision).SingleOrDefaultAsync(ct);
    }
}
