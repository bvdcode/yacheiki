using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Mvc;
using System.ComponentModel.DataAnnotations;
using Yacheiki.Server.Handlers.Documents;
using Yacheiki.Server.Models;
using Yacheiki.Server.Models.Dto;
using Yacheiki.Server.Models.Requests;
using Yacheiki.Server.Services;
using Yacheiki.Server.Database;

namespace Yacheiki.Server.Controllers
{
    [ApiController, Route("api/shared/documents")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public class SharedDocumentsController(IMediator mediator, YacheikiDbContext db)
        : ControllerBase
    {
        [HttpGet("{id:guid}")]
        public async Task<IActionResult> ReadAsync(Guid id, [FromQuery, Required] Guid link,
            [Range(0, long.MaxValue)] long? after, CancellationToken ct)
        {
            DocumentGuest? guest = await DocumentGuestAccess.ResolveAsync(db, id, link, ct);
            if (guest is null)
            {
                return NotFound();
            }
            DocumentState? state = await mediator.Send(new ReadGuestDocument(guest, id, after), ct);
            return state is null ? NotFound() : Ok(state);
        }

        [HttpPost("{id:guid}/batches")]
        public async Task<IActionResult> SubmitAsync(Guid id, [FromQuery, Required] Guid link,
            BatchInput input, CancellationToken ct)
        {
            DocumentGuest? guest = await DocumentGuestAccess.ResolveAsync(db, id, link, ct);
            if (guest is null || !guest.CanEdit)
            {
                return NotFound();
            }
            long? revision = await mediator.Send(new SubmitGuestBatch(guest, id, input), ct);
            return revision switch
            {
                null => NotFound(),
                SubmitBatchHandler.Conflict => Conflict(),
                _ => Ok(new { Revision = revision }),
            };
        }
    }
}
