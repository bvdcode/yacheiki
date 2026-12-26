// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record SubmitBatch(Guid UserId, Guid Id, BatchInput Input) : IRequest<long?>;

    internal class SubmitBatchHandler(YacheikiDbContext db, DocumentBatchWriter writer)
        : IRequestHandler<SubmitBatch, long?>
    {
        public const long Conflict = DocumentBatchWriter.Conflict;

        public async Task<long?> Handle(SubmitBatch request, CancellationToken ct)
        {
            BatchInput input = request.Input;
            IQueryable<DocumentBatch> previous = db.DocumentBatches.AsNoTracking().Where(batch => batch.DocumentId == request.Id
                && batch.AuthorId == request.UserId && batch.ClientId == input.ClientId && batch.Sequence == input.Sequence);
            IQueryable<Document> writable = db.Documents.ForUser(request.UserId, write: true).Where(d => d.Id == request.Id);
            return await writer.SubmitAsync(request.Id, input, writable, previous, request.UserId, null, null, ct);
        }
    }
}
