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
        public async Task<DocumentState?> Handle(ReadDocument request, CancellationToken ct)
        {
            DocumentState? state = await db.ReadStateAsync(request.UserId, request.Id, request.After is null, ct);
            if (state is null)
            {
                return null;
            }
            long after = request.After ?? state.SnapshotRevision;
            return state with { Batches = await db.ReadBatchPageAsync(request.Id, after, state.Document.Revision, ct) };
        }
    }
}
