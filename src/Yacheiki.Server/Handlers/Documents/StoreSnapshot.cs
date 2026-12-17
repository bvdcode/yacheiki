// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record StoreSnapshot(Guid UserId, Guid Id, SnapshotInput Input) : IRequest<bool>;

    internal class StoreSnapshotHandler(YacheikiDbContext db, ILogger<StoreSnapshotHandler> logger)
        : IRequestHandler<StoreSnapshot, bool>
    {
        public async Task<bool> Handle(StoreSnapshot request, CancellationToken ct)
        {
            SnapshotInput input = request.Input;
            Document? document = await db.Documents.Where(d => d.Id == request.Id && d.OwnerId == request.UserId
                    && d.Revision == input.Revision && d.SnapshotRevision < input.Revision)
                .SingleOrDefaultAsync(ct);
            if (document is null)
            {
                return false;
            }
            document.Snapshot = input.Snapshot;
            document.SnapshotRevision = input.Revision;
            try
            {
                await db.SaveChangesAsync(ct);
                return true;
            }
            catch (DbUpdateConcurrencyException)
            {
                logger.LogDebug("Snapshot superseded for {DocumentId}", request.Id);
                return false;
            }
        }
    }
}
