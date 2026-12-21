// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Models.Dto;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record ListDocuments(Guid UserId, string? Search = null, int Offset = 0, int? Limit = null, Guid? DocumentId = null)
        : IRequest<DocumentDto[]>;

    internal class ListDocumentsHandler(YacheikiDbContext db) : IRequestHandler<ListDocuments, DocumentDto[]>
    {
        public Task<DocumentDto[]> Handle(ListDocuments request, CancellationToken ct)
        {
            IQueryable<Document> documents = db.Documents.ForUser(request.UserId);
            if (request.DocumentId is Guid id)
            {
                documents = documents.Where(document => document.Id == id);
            }
            if (!string.IsNullOrEmpty(request.Search))
            {
                string search = request.Search.ToLowerInvariant();
                documents = documents.Where(document => document.Title.ToLower().Contains(search));
            }
            documents = documents.OrderByDescending(document => document.UpdatedAt).ThenBy(document => document.Id);
            if (request.Limit is int limit)
            {
                documents = documents.Skip(request.Offset).Take(limit);
            }
            return documents.Summaries(request.UserId).ToArrayAsync(ct);
        }
    }
}
