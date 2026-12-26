using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Database;
using Yacheiki.Server.Models.Dto;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record ReadSharedLinks(Guid UserId, Guid Id) : IRequest<SharedLinksDto?>;

    internal class ReadSharedLinksHandler(YacheikiDbContext db) : IRequestHandler<ReadSharedLinks, SharedLinksDto?>
    {
        public Task<SharedLinksDto?> Handle(ReadSharedLinks request, CancellationToken ct)
            => db.Documents.Where(document => document.Id == request.Id && document.OwnerId == request.UserId)
                .Select(document => (SharedLinksDto?)new SharedLinksDto(document.ViewLinkId, document.EditLinkId))
                .SingleOrDefaultAsync(ct);
    }
}
