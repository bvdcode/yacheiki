// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Models.Dto;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record ListDocuments(Guid UserId) : IRequest<DocumentDto[]>;

    internal class ListDocumentsHandler(YacheikiDbContext db) : IRequestHandler<ListDocuments, DocumentDto[]>
    {
        public Task<DocumentDto[]> Handle(ListDocuments request, CancellationToken ct)
            => db.Documents.ForUser(request.UserId).OrderByDescending(d => d.UpdatedAt)
                .ThenBy(d => d.Id).Summaries(request.UserId).ToArrayAsync(ct);
    }
}
