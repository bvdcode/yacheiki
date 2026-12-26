// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.EntityFrameworkCore;
using ModelContextProtocol;
using System.Runtime.CompilerServices;
using Yacheiki.Server.Models;
using Yacheiki.Server.Models.Dto;

namespace Yacheiki.Server.Handlers.Documents
{
    internal static class DocumentQueries
    {
        private const int BatchPageSize = 32;
        private const int BatchPageCharacterBudget = 4 * 1024 * 1024;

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

        public static Task<DocumentState?> ReadStateAsync(this YacheikiDbContext db, Guid userId, Guid id,
            bool includeSnapshot, CancellationToken ct)
            => db.Documents.ForUser(userId).Where(document => document.Id == id).Summaries(userId)
                .Join(db.Documents, summary => summary.Id, document => document.Id,
                    (summary, document) => new DocumentState(summary,
                        includeSnapshot ? document.Snapshot : null,
                        includeSnapshot ? document.SnapshotRevision : 0, Array.Empty<BatchDto>()))
                .SingleOrDefaultAsync(ct);

        public static IQueryable<BatchDto> Batches(this YacheikiDbContext db, Guid id, long after, long through)
            => db.DocumentBatches.Where(batch => batch.DocumentId == id && batch.Revision > after && batch.Revision <= through)
                .OrderBy(batch => batch.Revision).Select(batch => new BatchDto
                {
                    Id = batch.Id, Revision = batch.Revision, ClientId = batch.ClientId,
                    Sequence = batch.Sequence, Operations = batch.Operations,
                });

        public static async Task<BatchDto[]> ReadBatchPageAsync(this YacheikiDbContext db, Guid id, long after,
            long through, CancellationToken ct)
        {
            IAsyncEnumerable<BatchDto> history = db.Batches(id, after, through).Take(BatchPageSize).AsAsyncEnumerable();
            List<BatchDto> batches = [];
            int remaining = BatchPageCharacterBudget;
            await foreach (BatchDto batch in history.WithCancellation(ct))
            {
                batches.Add(batch);
                remaining -= batch.Operations.Length;
                if (remaining <= 0)
                {
                    break;
                }
            }
            return [.. batches];
        }

        public static async IAsyncEnumerable<BatchDto> ReplayAsync(this YacheikiDbContext db, Guid userId,
            DocumentState state, [EnumeratorCancellation] CancellationToken ct = default)
        {
            Guid id = state.Document.Id;
            long revision = state.SnapshotRevision;
            long target = state.Document.Revision;
            if (revision == target)
            {
                yield break;
            }

            IQueryable<Document> readable = db.Documents.ForUser(userId).Where(document => document.Id == id);
            IQueryable<BatchDto> batches = db.Batches(id, revision, target).Where(_ => readable.Any());
            await foreach (BatchDto batch in batches.AsAsyncEnumerable().WithCancellation(ct))
            {
                if (batch.Revision != ++revision)
                {
                    throw new McpException("Incomplete workbook history.");
                }
                yield return batch;
            }
            if (revision != target)
            {
                throw new McpException("Incomplete workbook history.");
            }
        }

        public static async Task<string[]> AudienceAsync(this YacheikiDbContext db, Guid id, CancellationToken ct)
        {
            Guid[] users = await db.Documents.Where(d => d.Id == id).Select(d => d.OwnerId)
                .Union(db.DocumentAccess.Where(m => m.DocumentId == id).Select(m => m.UserId)).ToArrayAsync(ct);
            return Array.ConvertAll(users, user => user.ToString());
        }
    }
}
