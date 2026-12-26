using Yacheiki.Server.Database;
using Yacheiki.Server.Models;
using Microsoft.EntityFrameworkCore;

namespace Yacheiki.Server.Services
{
    internal static class DocumentGuestAccess
    {
        public static IQueryable<Document> Readable(this IQueryable<Document> documents, Guid link)
            => documents.Where(document => document.ViewLinkId == link || document.EditLinkId == link);

        public static async Task<DocumentGuest?> ResolveAsync(YacheikiDbContext db, Guid documentId, Guid link,
            CancellationToken ct)
        {
            var value = await db.Documents.Where(document => document.Id == documentId)
                .Select(document => new { document.ViewLinkId, document.EditLinkId })
                .SingleOrDefaultAsync(ct);
            return value is { } && (value.EditLinkId == link || value.ViewLinkId == link)
                ? new DocumentGuest(link, value.EditLinkId == link) : null;
        }
    }
}
