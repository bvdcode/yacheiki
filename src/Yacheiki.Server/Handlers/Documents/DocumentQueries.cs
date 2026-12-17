// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Models.Dto;

namespace Yacheiki.Server.Handlers.Documents
{
    internal static class DocumentQueries
    {
        public static Task<long?> OwnedRevisionAsync(this YacheikiDbContext db, Guid id, Guid ownerId, CancellationToken ct)
            => db.Documents.Where(d => d.Id == id && d.OwnerId == ownerId)
                .Select(d => (long?)d.Revision).SingleOrDefaultAsync(ct);

        public static IQueryable<Document> ForUser(this IQueryable<Document> documents, Guid userId, bool write = false)
            => documents.Where(d => d.OwnerId == userId || d.Members.Any(m => m.UserId == userId && (!write || m.CanEdit)));

        public static IQueryable<DocumentDto> Summaries(this IQueryable<Document> documents, Guid userId)
            => documents.Select(d => new DocumentDto
            {
                Id = d.Id, Title = d.Title, Owner = d.Owner.Username, IsOwner = d.OwnerId == userId,
                CanEdit = d.OwnerId == userId || d.Members.Any(m => m.UserId == userId && m.CanEdit),
                Revision = d.Revision, Modified = d.UpdatedAt,
            });

        public static async Task<string[]> AudienceAsync(this YacheikiDbContext db, Guid id, CancellationToken ct)
        {
            Guid[] users = await db.Documents.Where(d => d.Id == id).Select(d => d.OwnerId)
                .Union(db.DocumentAccess.Where(m => m.DocumentId == id).Select(m => m.UserId)).ToArrayAsync(ct);
            return Array.ConvertAll(users, user => user.ToString());
        }
    }
}
