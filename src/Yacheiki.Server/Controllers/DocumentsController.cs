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
    public class DocumentsController(IMediator mediator) : ControllerBase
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
    }
}
