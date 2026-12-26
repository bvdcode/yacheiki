// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.ComponentModel.DataAnnotations;
using Yacheiki.Server.Auth;
using Yacheiki.Server.Handlers.Documents;
using Yacheiki.Server.Models;
using Yacheiki.Server.Models.Dto;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Controllers
{
    [ApiController, Authorize, AutoValidateAntiforgeryToken]
    [Route("api/documents")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public class DocumentsController(IMediator mediator, ILogger<DocumentsController> logger) : ControllerBase
    {
        private Guid UserId => Session.GetUserId(User) ?? throw new InvalidOperationException("Missing user ID.");

        [HttpGet]
        public async Task<IActionResult> ListAsync(CancellationToken ct)
            => Ok(await mediator.Send(new ListDocuments(UserId), ct));

        [HttpPost]
        [RequestSizeLimit(WorkbookSnapshotAttribute.RequestLimit)]
        public async Task<IActionResult> CreateAsync(CreateDocumentInput input, CancellationToken ct)
            => Ok(new { Id = await mediator.Send(new CreateDocument(UserId, input.Title, input.Snapshot), ct) });

        [HttpPut("{id:guid}")]
        [TypeFilter<DocumentConflictFilter>]
        public async Task<IActionResult> RenameAsync(Guid id, DocumentInput input, CancellationToken ct)
            => await mediator.Send(new RenameDocument(UserId, id, input.Title), ct) ? NoContent() : NotFound();

        [HttpDelete("{id:guid}")]
        [TypeFilter<DocumentConflictFilter>]
        public async Task<IActionResult> DeleteAsync(Guid id, CancellationToken ct)
            => await mediator.Send(new DeleteDocument(UserId, id), ct) ? NoContent() : NotFound();

        [HttpGet("{id:guid}"), CompressDocument]
        public async Task<IActionResult> ReadAsync(Guid id, [Range(0, long.MaxValue)] long? after, CancellationToken ct)
        {
            DocumentState? state = await mediator.Send(new ReadDocument(UserId, id, after), ct);
            return state is null ? NotFound() : Ok(state);
        }

        [HttpPost("{id:guid}/batches")]
        [Consumes("application/json")]
        [TypeFilter<DocumentConflictFilter>]
        [RequestSizeLimit(4 * 1024 * 1024)]
        public async Task<IActionResult> SubmitAsync(Guid id, BatchInput input, CancellationToken ct)
        {
            long? revision = await mediator.Send(new SubmitBatch(UserId, id, input), ct);
            return revision switch
            {
                null => NotFound(),
                SubmitBatchHandler.Conflict => Conflict(),
                _ => Ok(new { Revision = revision }),
            };
        }

        [HttpPost("{id:guid}/batches")]
        [Consumes("multipart/form-data")]
        [TypeFilter<DocumentConflictFilter>]
        [RequestSizeLimit(CompressedBatch.RequestLimit)]
        [RequestFormLimits(MultipartBodyLengthLimit = CompressedBatch.PartLimit)]
        public async Task<IActionResult> SubmitCompressedAsync(Guid id, [FromForm] CompressedBatch upload, CancellationToken ct)
        {
            BatchInput? input;
            try
            {
                input = await upload.DecodeAsync(ct);
            }
            catch (Exception error) when (error is InvalidDataException or EndOfStreamException or System.Text.Json.JsonException)
            {
                logger.LogDebug(error, "Invalid compressed batch for {DocumentId}", id);
                return BadRequest();
            }
            if (input is null || !TryValidateModel(input))
            {
                return BadRequest();
            }
            return await SubmitAsync(id, input, ct);
        }

        [HttpPut("{id:guid}/snapshot")]
        [RequestSizeLimit(WorkbookSnapshotAttribute.RequestLimit)]
        public async Task<IActionResult> SaveSnapshotAsync(Guid id, SnapshotInput input, CancellationToken ct)
            => await mediator.Send(new StoreSnapshot(UserId, id, input.Revision), ct) ? NoContent() : Conflict();

        [HttpGet("{id:guid}/members")]
        public async Task<IActionResult> MembersAsync(Guid id, CancellationToken ct)
        {
            MemberDto[]? members = await mediator.Send(new ListMembers(UserId, id), ct);
            return members is null ? NotFound() : Ok(members);
        }

        [HttpPut("{id:guid}/members")]
        [TypeFilter<DocumentConflictFilter>]
        public async Task<IActionResult> ShareAsync(Guid id, AccessInput input, CancellationToken ct)
            => await mediator.Send(new ChangeAccess(UserId, id, input), ct) ? NoContent() : NotFound();

        [HttpGet("{id:guid}/links")]
        public async Task<IActionResult> LinksAsync(Guid id, CancellationToken ct)
            => (await mediator.Send(new ReadSharedLinks(UserId, id), ct)) is { } links ? Ok(links) : NotFound();

        [HttpPost("{id:guid}/links/{mode}")]
        public async Task<IActionResult> CreateLinkAsync(Guid id, string mode, CancellationToken ct)
            => await ChangeLinkAsync(id, mode, true, ct);

        [HttpDelete("{id:guid}/links/{mode}")]
        public async Task<IActionResult> DeleteLinkAsync(Guid id, string mode, CancellationToken ct)
            => await ChangeLinkAsync(id, mode, false, ct);

        private async Task<IActionResult> ChangeLinkAsync(Guid id, string mode, bool enabled, CancellationToken ct)
        {
            bool edit;
            switch (mode)
            {
                case "view":
                    edit = false;
                    break;
                case "edit":
                    edit = true;
                    break;
                default:
                    return NotFound();
            }
            SharedLinksDto? links = await mediator.Send(new ChangeSharedLink(UserId, id, edit, enabled), ct);
            return links is null ? NotFound() : Ok(links);
        }
    }
}
