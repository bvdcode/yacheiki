// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Yacheiki.Server.Hubs;
using Yacheiki.Server.Models;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Handlers.Documents
{
    internal class DocumentBatchWriter(YacheikiDbContext db, IHubContext<DocumentHub, IDocumentClient> hub,
        ILogger<DocumentBatchWriter> logger)
    {
        public const long Conflict = -1;

        public async Task<long?> SubmitAsync(
            Guid documentId,
            BatchInput input,
            IQueryable<Document> writable,
            IQueryable<DocumentBatch> previous,
            Guid? authorId,
            Guid? guestId,
            Func<long, DateTime, Task>? onCommitted,
            CancellationToken ct)
        {
            string operations = input.Operations.GetRawText();
            var state = await writable.Select(document => new
            {
                document.Revision,
                Previous = previous.FirstOrDefault(),
            }).SingleOrDefaultAsync(ct);
            if (state is null)
            {
                return null;
            }
            if (state.Previous is not null || state.Revision != input.BaseRevision)
            {
                return Acknowledge(state.Previous, operations);
            }

            long revision = state.Revision + 1;
            Document document = new(documentId) { Revision = state.Revision };
            db.Attach(document);
            document.Revision = revision;
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(ct);
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                logger.LogDebug("Revision advanced while committing to {DocumentId}", documentId);
                await transaction.RollbackAsync(ct);
                return Acknowledge(await previous.SingleOrDefaultAsync(ct), operations);
            }

            if (!await writable.AnyAsync(ct))
            {
                await transaction.RollbackAsync(ct);
                return null;
            }

            db.DocumentBatches.Add(new()
            {
                DocumentId = documentId,
                AuthorId = authorId,
                GuestId = guestId,
                Revision = revision,
                ClientId = input.ClientId,
                Sequence = input.Sequence,
                Operations = operations,
            });
            await db.SaveChangesAsync(ct);
            string[] audience = await db.AudienceAsync(documentId, ct);
            await transaction.CommitAsync(ct);
            await hub.Clients.Users(audience).DocumentChanged(documentId, revision, document.UpdatedAt);
            if (onCommitted is not null)
            {
                await onCommitted(revision, document.UpdatedAt);
            }
            return revision;
        }

        private static long Acknowledge(DocumentBatch? previous, string operations)
            => previous is not null && previous.Operations == operations ? previous.Revision : Conflict;
    }
}
