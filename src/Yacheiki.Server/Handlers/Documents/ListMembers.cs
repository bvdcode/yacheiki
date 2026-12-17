// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Models.Dto;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record ListMembers(Guid UserId, Guid Id) : IRequest<MemberDto[]?>;

    internal class ListMembersHandler(YacheikiDbContext db) : IRequestHandler<ListMembers, MemberDto[]?>
    {
        public async Task<MemberDto[]?> Handle(ListMembers request, CancellationToken ct)
        {
            if (!await db.Documents.AnyAsync(d => d.Id == request.Id && d.OwnerId == request.UserId, ct))
            {
                return null;
            }
            return await db.DocumentAccess.Where(m => m.DocumentId == request.Id).OrderBy(m => m.User.Username)
                .Select(m => new MemberDto { Id = m.Id, Username = m.User.Username, CanEdit = m.CanEdit }).ToArrayAsync(ct);
        }
    }
}
