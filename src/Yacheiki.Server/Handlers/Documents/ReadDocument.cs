// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Models.Dto;
using Yacheiki.Server.Models;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record ReadDocument(Guid UserId, Guid Id, long? After) : IRequest<DocumentState?>;

    internal class ReadDocumentHandler(YacheikiDbContext db) : IRequestHandler<ReadDocument, DocumentState?>
    {
        private const int PageSize = 32;
        private const int PageCharacterBudget = 4 * 1024 * 1024;

        public async Task<DocumentState?> Handle(ReadDocument request, CancellationToken ct)
        {
            IQueryable<Document> query = db.Documents.ForUser(request.UserId).Where(d => d.Id == request.Id);
            bool initial = request.After is null;
            var state = await query.Summaries(request.UserId)
                .Join(db.Documents, summary => summary.Id, d => d.Id, (summary, d) => new
                {
                    Document = summary,
                    Snapshot = initial ? d.Snapshot : null,
                    SnapshotRevision = initial ? d.SnapshotRevision : 0,
                }).SingleOrDefaultAsync(ct);
            if (state is null)
            {
                return null;
            }
            DocumentDto document = state.Document;
            long after = request.After ?? state.SnapshotRevision;
            var history = db.DocumentBatches
                .Where(batch => batch.DocumentId == request.Id && batch.Revision > after && batch.Revision <= document.Revision)
                .OrderBy(batch => batch.Revision).Take(PageSize).Select(batch => new BatchDto
                {
                    Id = batch.Id, Revision = batch.Revision, ClientId = batch.ClientId,
                    Sequence = batch.Sequence, Operations = batch.Operations,
                }).AsAsyncEnumerable();
            List<BatchDto> batches = [];
            int remaining = PageCharacterBudget;
            await foreach (BatchDto batch in history.WithCancellation(ct))
            {
                batches.Add(batch);
                remaining -= batch.Operations.Length;
                if (remaining <= 0)
                {
                    break;
                }
            }
            return new(document, state.Snapshot, state.SnapshotRevision, [.. batches]);
        }
    }
}
