// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.SignalR;
using Yacheiki.Server.Hubs;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record RenameDocument(Guid UserId, Guid Id, string Title) : IRequest<bool>;

    internal class RenameDocumentHandler(YacheikiDbContext db, IHubContext<DocumentHub, IDocumentClient> hub)
        : IRequestHandler<RenameDocument, bool>
    {
        public async Task<bool> Handle(RenameDocument request, CancellationToken ct)
        {
            string title = request.Title.Trim();
            long? revision = await db.Documents.Where(d => d.Id == request.Id && d.OwnerId == request.UserId)
                .Select(d => (long?)d.Revision).SingleOrDefaultAsync(ct);
            if (revision is null)
            {
                return false;
            }
            Document document = new(request.Id) { Revision = revision.Value };
            db.Attach(document);
            document.Title = title;
            await db.SaveChangesAsync(ct);
            await hub.Clients.Users(await db.AudienceAsync(request.Id, ct)).CatalogChanged(request.Id);
            return true;
        }
    }
}
