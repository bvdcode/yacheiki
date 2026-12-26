using Yacheiki.Server.Database;
using Yacheiki.Server.Models;
using Microsoft.EntityFrameworkCore;

namespace Yacheiki.Server.Services
{
    internal static class DocumentGuestAccess
    {
        public static async Task<DocumentGuest?> ResolveAsync(YacheikiDbContext db, Guid documentId, Guid link,
            CancellationToken ct, Guid? guestId = null)
        {
            var value = await db.Documents.Where(document => document.Id == documentId)
                .Select(document => new { document.ViewLinkId, document.EditLinkId })
                .SingleOrDefaultAsync(ct);
            Guid id = guestId is Guid candidate && candidate != Guid.Empty ? candidate : link;
            return value is { } && (value.EditLinkId == link || value.ViewLinkId == link)
                ? new DocumentGuest(link, id, value.EditLinkId == link) : null;
        }
    }
}
