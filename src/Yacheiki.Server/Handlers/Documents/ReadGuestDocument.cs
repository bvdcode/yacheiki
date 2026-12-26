using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Models;
using Yacheiki.Server.Models.Dto;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record ReadGuestDocument(DocumentGuest Guest, Guid Id, long? After) : IRequest<DocumentState?>;

    internal class ReadGuestDocumentHandler(YacheikiDbContext db) : IRequestHandler<ReadGuestDocument, DocumentState?>
    {
        public async Task<DocumentState?> Handle(ReadGuestDocument request, CancellationToken ct)
        {
            var source = await db.Documents.Where(document => document.Id == request.Id
                    && (document.ViewLinkId == request.Guest.LinkId || document.EditLinkId == request.Guest.LinkId))
                .Select(document => new
                {
                    document.Id, document.Title, Owner = document.Owner.Username, document.Revision,
                    document.UpdatedAt, document.Snapshot, document.SnapshotRevision,
                })
                .SingleOrDefaultAsync(ct);
            if (source is null)
            {
                return null;
            }
            DocumentDto summary = new()
            {
                Id = source.Id, Title = source.Title, Owner = source.Owner, IsOwner = false,
                CanEdit = request.Guest.CanEdit, Revision = source.Revision, Modified = source.UpdatedAt,
            };
            long after = request.After ?? source.SnapshotRevision;
            List<BatchDto> batches = await db.Batches(request.Id, after, source.Revision).Take(32).ToListAsync(ct);
            return new DocumentState(summary, request.After is null ? source.Snapshot : null,
                request.After is null ? source.SnapshotRevision : 0, [.. batches]);
        }
    }
}
