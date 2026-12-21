// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.SignalR;
using Yacheiki.Server.Hubs;
using Microsoft.EntityFrameworkCore.Storage;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record SubmitBatch(Guid UserId, Guid Id, BatchInput Input) : IRequest<long?>;

    internal class SubmitBatchHandler(YacheikiDbContext db, IHubContext<DocumentHub, IDocumentClient> hub,
        ILogger<SubmitBatchHandler> logger)
        : IRequestHandler<SubmitBatch, long?>
    {
        public const long Conflict = -1;

        public async Task<long?> Handle(SubmitBatch request, CancellationToken ct)
        {
            BatchInput input = request.Input;
            string operations = input.Operations.GetRawText();
            IQueryable<DocumentBatch> previous = db.DocumentBatches.AsNoTracking().Where(batch => batch.DocumentId == request.Id
                && batch.AuthorId == request.UserId && batch.ClientId == input.ClientId && batch.Sequence == input.Sequence);
            IQueryable<Document> writable = db.Documents.ForUser(request.UserId, write: true).Where(d => d.Id == request.Id);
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
            Document document = new(request.Id) { Revision = state.Revision };
            db.Attach(document);
            document.Revision = revision;
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(ct);
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                logger.LogDebug("Revision advanced while committing to {DocumentId}", request.Id);
                await transaction.RollbackAsync(ct);
                return Acknowledge(await previous.SingleOrDefaultAsync(ct), operations);
            }

            // The document row is now locked until commit. A revocation may have won that lock.
            if (!await writable.AnyAsync(ct))
            {
                return null;
            }
            db.DocumentBatches.Add(new()
            {
                DocumentId = request.Id, AuthorId = request.UserId, Revision = revision,
                ClientId = input.ClientId, Sequence = input.Sequence, Operations = operations,
            });
            await db.SaveChangesAsync(ct);
            string[] audience = await db.AudienceAsync(request.Id, ct);
            await transaction.CommitAsync(ct);
            await hub.Clients.Users(audience).DocumentChanged(request.Id, revision, document.UpdatedAt);
            return revision;
        }

        private static long Acknowledge(DocumentBatch? previous, string operations)
            => previous is not null && previous.Operations == operations ? previous.Revision : Conflict;
    }
}
