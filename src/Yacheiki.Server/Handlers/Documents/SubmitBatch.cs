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
            IQueryable<Document> writable = db.Documents.ForUser(request.UserId, write: true).Where(d => d.Id == request.Id);
            long? current = await writable.Select(d => (long?)d.Revision).SingleOrDefaultAsync(ct);
            if (current is null)
            {
                return null;
            }
            if (current != input.BaseRevision)
            {
                return await PreviousAsync(request, operations, ct) ?? Conflict;
            }

            long revision = current.Value + 1;
            Document document = new(request.Id) { Revision = current.Value };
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
                return await PreviousAsync(request, operations, ct) ?? Conflict;
            }

            // The document row is now locked until commit. A revocation may have won that lock.
            if (!await writable.AnyAsync(ct))
            {
                return null;
            }
            if (await PreviousAsync(request, operations, ct) is long previous)
            {
                return previous;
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

        private async Task<long?> PreviousAsync(SubmitBatch request, string operations, CancellationToken ct)
        {
            BatchInput input = request.Input;
            var previous = await db.DocumentBatches.Where(b => b.DocumentId == request.Id && b.AuthorId == request.UserId
                    && b.ClientId == input.ClientId && b.Sequence == input.Sequence)
                .Select(b => new { b.Revision, b.Operations }).SingleOrDefaultAsync(ct);
            if (previous is null)
            {
                return null;
            }
            return previous.Operations == operations ? previous.Revision : Conflict;
        }
    }
}
