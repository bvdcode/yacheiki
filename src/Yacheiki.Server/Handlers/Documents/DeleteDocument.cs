// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Yacheiki.Server.Hubs;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record DeleteDocument(Guid UserId, Guid Id) : IRequest<bool>;

    internal class DeleteDocumentHandler(YacheikiDbContext db, IHubContext<DocumentHub, IDocumentClient> hub, DocumentPresence presence)
        : IRequestHandler<DeleteDocument, bool>
    {
        public async Task<bool> Handle(DeleteDocument request, CancellationToken ct)
        {
            long? revision = await db.OwnedRevisionAsync(request.Id, request.UserId, ct);
            if (revision is null)
            {
                return false;
            }

            // Lock the same document row as batch and permission updates before reading dependent rows.
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(ct);
            Document document = new(request.Id) { Revision = revision.Value };
            db.Attach(document).Property(d => d.UpdatedAt).IsModified = true;
            await db.SaveChangesAsync(ct);

            string[] audience = await db.AudienceAsync(request.Id, ct);
#pragma warning disable EEX0015
            await db.DocumentBatches.Where(b => b.DocumentId == request.Id).ExecuteDeleteAsync(ct);
            await db.DocumentAccess.Where(a => a.DocumentId == request.Id).ExecuteDeleteAsync(ct);
#pragma warning restore EEX0015
            db.Documents.Remove(document);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            presence.Close(request.Id);
            await hub.Clients.Users(audience).CatalogChanged(request.Id);
            return true;
        }
    }
}
