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
    public class SharedDocumentsController(IMediator mediator, YacheikiDbContext db,
        ILogger<SharedDocumentsController> logger)
        : ControllerBase
    {
        [HttpGet("{id:guid}"), CompressDocument]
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
        [Consumes("application/json")]
        [TypeFilter<DocumentConflictFilter>]
        [RequestSizeLimit(4 * 1024 * 1024)]
        public async Task<IActionResult> SubmitAsync(Guid id, [FromQuery, Required] Guid link,
            [FromQuery] Guid? guest, BatchInput input, CancellationToken ct)
        {
            DocumentGuest? identity = await DocumentGuestAccess.ResolveAsync(db, id, link, ct, guest);
            return identity is null ? NotFound() : await SubmitAsync(id, identity, input, ct);
        }

        [HttpPost("{id:guid}/batches")]
        [Consumes("multipart/form-data")]
        [TypeFilter<DocumentConflictFilter>]
        [RequestSizeLimit(CompressedBatch.RequestLimit)]
        [RequestFormLimits(MultipartBodyLengthLimit = CompressedBatch.PartLimit)]
        public async Task<IActionResult> SubmitCompressedAsync(Guid id, [FromQuery, Required] Guid link,
            [FromQuery] Guid? guest, [FromForm] CompressedBatch upload, CancellationToken ct)
        {
            DocumentGuest? identity = await DocumentGuestAccess.ResolveAsync(db, id, link, ct, guest);
            if (identity is null)
            {
                return NotFound();
            }
            BatchInput? input;
            try
            {
                input = await upload.DecodeAsync(ct);
            }
            catch (Exception error) when (error is InvalidDataException or EndOfStreamException or System.Text.Json.JsonException)
            {
                logger.LogDebug(error, "Invalid compressed shared batch for {DocumentId}", id);
                return BadRequest();
            }
            if (input is null || !TryValidateModel(input))
            {
                return BadRequest();
            }
            return await SubmitAsync(id, identity, input, ct);
        }

        private async Task<IActionResult> SubmitAsync(Guid id, DocumentGuest guest, BatchInput input,
            CancellationToken ct)
        {
            if (!guest.CanEdit)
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
