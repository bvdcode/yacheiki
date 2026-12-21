// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using ModelContextProtocol;
using System.Text.Json;
using Yacheiki.Server.Mcp;
using Yacheiki.Server.Models;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record StoreSnapshot(Guid UserId, Guid Id, long Revision) : IRequest<bool>;

    internal class StoreSnapshotHandler(YacheikiDbContext db, RecalcEngine engine,
        ILogger<StoreSnapshotHandler> logger)
        : IRequestHandler<StoreSnapshot, bool>
    {
        private static readonly JsonElement SnapshotAction = JsonSerializer.SerializeToElement(new { kind = "snapshot" });

        public async Task<bool> Handle(StoreSnapshot request, CancellationToken ct)
        {
            DocumentState? state = await db.ReadStateAsync(request.UserId, request.Id, true, ct);
            if (state is null || !state.Document.IsOwner || state.Document.Revision != request.Revision)
            {
                return false;
            }
            if (state.SnapshotRevision == request.Revision)
            {
                return true;
            }

            try
            {
                EngineResult snapshot = await engine.RunAsync(state, db.ReplayAsync(request.UserId, state),
                    false, Guid.NewGuid(), SnapshotAction, ct);
                Document document = new(request.Id) { Revision = request.Revision };
                db.Attach(document);
                document.Snapshot = snapshot.Result.GetBytesFromBase64();
                document.SnapshotRevision = request.Revision;
                await db.SaveChangesAsync(ct);
                return true;
            }
            catch (DbUpdateConcurrencyException)
            {
                logger.LogDebug("Snapshot superseded for {DocumentId}", request.Id);
                return false;
            }
            catch (McpException error)
            {
                logger.LogWarning(error, "Could not create a snapshot for {DocumentId} at revision {Revision}", request.Id, request.Revision);
                return false;
            }
        }
    }
}
