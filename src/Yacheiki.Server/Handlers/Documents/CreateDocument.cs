// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.SignalR;
using System.Text.Json;
using Yacheiki.Server.Hubs;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record CreateDocument(Guid UserId, string Title, JsonElement? Snapshot) : IRequest<Guid>;

    internal class CreateDocumentHandler(YacheikiDbContext db, IHubContext<DocumentHub, IDocumentClient> hub)
        : IRequestHandler<CreateDocument, Guid>
    {
        public async Task<Guid> Handle(CreateDocument request, CancellationToken ct)
        {
            JsonElement? snapshot = request.Snapshot?.Clone();
            Document document = new() { OwnerId = request.UserId, Title = request.Title.Trim(), Snapshot = snapshot };
            db.Documents.Add(document);
            await db.SaveChangesAsync(ct);
            await hub.Clients.User(request.UserId.ToString()).CatalogChanged(document.Id);
            return document.Id;
        }
    }
}
