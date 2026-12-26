using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Yacheiki.Server.Hubs;
using Yacheiki.Server.Models;
using Yacheiki.Server.Services;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record JoinGuestDocument(Guid DocumentId, Guid LinkId, string ConnectionId, WorkbookCursor Cursor)
        : IRequest<bool>;

    internal class JoinGuestDocumentHandler(YacheikiDbContext db, DocumentPresence presence)
        : IRequestHandler<JoinGuestDocument, bool>
    {
        public async Task<bool> Handle(JoinGuestDocument request, CancellationToken ct)
        {
            DocumentGuest? guest = await DocumentGuestAccess.ResolveAsync(db, request.DocumentId, request.LinkId, ct);
            if (guest is null)
            {
                return false;
            }
            presence.Reserve(request.DocumentId, request.ConnectionId, guest.Id, null, guest.LinkId);
            return await presence.ActivateAsync(request.DocumentId, request.ConnectionId, guest.Name, null, request.Cursor);
        }
    }
}
