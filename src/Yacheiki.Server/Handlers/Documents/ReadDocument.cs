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
            DocumentState? state = await db.ReadStateAsync(request.UserId, request.Id, request.After is null, ct);
            if (state is null)
            {
                return null;
            }
            long after = request.After ?? state.SnapshotRevision;
            var history = db.Batches(request.Id, after, state.Document.Revision).Take(PageSize).AsAsyncEnumerable();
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
            return state with { Batches = [.. batches] };
        }
    }
}
