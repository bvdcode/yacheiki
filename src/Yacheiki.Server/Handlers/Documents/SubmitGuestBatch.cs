using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Hubs;
using Yacheiki.Server.Models;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record SubmitGuestBatch(DocumentGuest Guest, Guid Id, BatchInput Input) : IRequest<long?>;

    internal class SubmitGuestBatchHandler(YacheikiDbContext db, DocumentBatchWriter writer,
        DocumentPresence presence)
        : IRequestHandler<SubmitGuestBatch, long?>
    {
        public async Task<long?> Handle(SubmitGuestBatch request, CancellationToken ct)
        {
            IQueryable<DocumentBatch> previous = db.DocumentBatches.AsNoTracking().Where(batch =>
                batch.DocumentId == request.Id && batch.AuthorId == null && batch.GuestId == request.Guest.Id
                && batch.ClientId == request.Input.ClientId && batch.Sequence == request.Input.Sequence);
            IQueryable<Document> writable = db.Documents.Where(document => document.Id == request.Id
                && document.EditLinkId == request.Guest.LinkId);
            return await writer.SubmitAsync(request.Id, request.Input, writable, previous, null, request.Guest.Id,
                (revision, modified) => presence.PublishGuestRevisionAsync(request.Id, revision, modified), ct);
        }
    }
}
