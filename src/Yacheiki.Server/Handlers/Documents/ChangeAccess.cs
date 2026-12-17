// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.SignalR;
using Yacheiki.Server.Hubs;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record ChangeAccess(Guid UserId, Guid Id, AccessInput Input) : IRequest<bool>;

    internal class ChangeAccessHandler(YacheikiDbContext db, IHubContext<DocumentHub, IDocumentClient> hub)
        : IRequestHandler<ChangeAccess, bool>
    {
        public async Task<bool> Handle(ChangeAccess request, CancellationToken ct)
        {
            long? revision = await db.Documents.Where(d => d.Id == request.Id && d.OwnerId == request.UserId)
                .Select(d => (long?)d.Revision).SingleOrDefaultAsync(ct);
            if (revision is null)
            {
                return false;
            }
            string normalized = request.Input.Username.Trim().ToUpperInvariant();
            Guid? userId = await db.Users.Where(user => user.NormalizedUsername == normalized && user.Id != request.UserId)
                .Select(user => (Guid?)user.Id).SingleOrDefaultAsync(ct);
            if (userId is not Guid target)
            {
                return false;
            }
            DocumentAccess? member = await db.DocumentAccess.SingleOrDefaultAsync(
                m => m.DocumentId == request.Id && m.UserId == target, ct);
            if (request.Input.CanEdit is bool canEdit)
            {
                if (member is null)
                {
                    member = new() { DocumentId = request.Id, UserId = target };
                    db.DocumentAccess.Add(member);
                }
                member.CanEdit = canEdit;
            }
            else if (member is not null)
            {
                db.DocumentAccess.Remove(member);
            }
            if (!db.ChangeTracker.HasChanges())
            {
                return true;
            }
            // Serialize permission changes and batch commits on the same document row.
            Document document = new(request.Id) { Revision = revision.Value };
            db.Attach(document).Property(d => d.UpdatedAt).IsModified = true;
            await db.SaveChangesAsync(ct);
            await hub.Clients.Users([target.ToString(), request.UserId.ToString()]).CatalogChanged(request.Id);
            return true;
        }
    }
}
