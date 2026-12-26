using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Yacheiki.Server.Hubs;
using Yacheiki.Server.Models;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record SubmitGuestBatch(DocumentGuest Guest, Guid Id, BatchInput Input) : IRequest<long?>;

    internal class SubmitGuestBatchHandler(YacheikiDbContext db, IHubContext<DocumentHub, IDocumentClient> hub,
        DocumentPresence presence, ILogger<SubmitGuestBatchHandler> logger)
        : IRequestHandler<SubmitGuestBatch, long?>
    {
        public async Task<long?> Handle(SubmitGuestBatch request, CancellationToken ct)
        {
            string operations = request.Input.Operations.GetRawText();
            IQueryable<DocumentBatch> previous = db.DocumentBatches.AsNoTracking().Where(batch =>
                batch.DocumentId == request.Id && batch.AuthorId == null && batch.GuestId == request.Guest.Id
                && batch.ClientId == request.Input.ClientId && batch.Sequence == request.Input.Sequence);
            var state = await db.Documents.Where(document => document.Id == request.Id
                    && document.EditLinkId == request.Guest.LinkId)
                .Select(document => new { document.Revision, Previous = previous.FirstOrDefault() })
                .SingleOrDefaultAsync(ct);
            if (state is null)
            {
                return null;
            }
            if (state.Previous is not null || state.Revision != request.Input.BaseRevision)
            {
                return state.Previous is { Operations: var existing } && existing == operations
                    ? state.Previous.Revision : SubmitBatchHandler.Conflict;
            }
            long revision = state.Revision + 1;
            Document document = new(request.Id) { Revision = state.Revision };
            db.Attach(document);
            document.Revision = revision;
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(ct);
            try
            {
                await db.SaveChangesAsync(ct);
                if (!await db.Documents.AnyAsync(item => item.Id == request.Id && item.EditLinkId == request.Guest.LinkId, ct))
                {
                    await transaction.RollbackAsync(ct);
                    return null;
                }
                db.DocumentBatches.Add(new()
                {
                    DocumentId = request.Id, GuestId = request.Guest.Id, Revision = revision,
                    ClientId = request.Input.ClientId, Sequence = request.Input.Sequence, Operations = operations,
                });
                await db.SaveChangesAsync(ct);
                string[] audience = await db.AudienceAsync(request.Id, ct);
                await transaction.CommitAsync(ct);
                await hub.Clients.Users(audience).DocumentChanged(request.Id, revision, document.UpdatedAt);
                await presence.PublishGuestRevisionAsync(request.Id, revision, document.UpdatedAt);
                return revision;
            }
            catch (DbUpdateConcurrencyException)
            {
                logger.LogDebug("Revision advanced while committing guest batch to {DocumentId}", request.Id);
                await transaction.RollbackAsync(ct);
                return SubmitBatchHandler.Conflict;
            }
        }
    }
}
