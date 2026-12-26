using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.SignalR;
using Yacheiki.Server.Database;
using Yacheiki.Server.Hubs;
using Yacheiki.Server.Models.Dto;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record ChangeSharedLink(Guid UserId, Guid Id, bool Edit, bool Enabled) : IRequest<SharedLinksDto?>;

    internal class ChangeSharedLinkHandler(YacheikiDbContext db, IHubContext<DocumentHub, IDocumentClient> hub,
        DocumentPresence presence) : IRequestHandler<ChangeSharedLink, SharedLinksDto?>
    {
        public async Task<SharedLinksDto?> Handle(ChangeSharedLink request, CancellationToken ct)
        {
            Document? document = await db.Documents.SingleOrDefaultAsync(
                item => item.Id == request.Id && item.OwnerId == request.UserId, ct);
            if (document is null)
            {
                return null;
            }
            Guid? previous = request.Edit ? document.EditLinkId : document.ViewLinkId;
            Guid? next = request.Enabled ? Guid.NewGuid() : null;
            if (request.Edit)
            {
                document.EditLinkId = next;
            }
            else
            {
                document.ViewLinkId = next;
            }
            await db.SaveChangesAsync(ct);
            if (previous is Guid revoked)
            {
                await presence.RevokeLinkAsync(request.Id, revoked);
            }
            await hub.Clients.Users(await db.AudienceAsync(request.Id, ct)).CatalogChanged(request.Id);
            return new(document.ViewLinkId, document.EditLinkId);
        }
    }
}
