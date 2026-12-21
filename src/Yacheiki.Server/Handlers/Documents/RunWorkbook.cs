// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using ModelContextProtocol;
using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using Yacheiki.Server.Mcp;
using Yacheiki.Server.Models;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record RunWorkbook(Guid UserId, Guid DocumentId, long? ExpectedRevision, JsonElement Action)
        : IRequest<WorkbookResult<JsonElement>>;

    internal class RunWorkbookHandler(YacheikiDbContext db, IMediator mediator, RecalcEngine engine)
        : IRequestHandler<RunWorkbook, WorkbookResult<JsonElement>>
    {
        private const string Conflict = "Document changed. Read it again before editing.";
        private const string Missing = "Document not found or access denied.";

        public async Task<WorkbookResult<JsonElement>> Handle(RunWorkbook request, CancellationToken ct)
        {
            DocumentState state = await db.ReadStateAsync(request.UserId, request.DocumentId, true, ct)
                ?? throw new McpException(Missing);
            long revision = state.Document.Revision;
            if (request.ExpectedRevision is long expected)
            {
                if (!state.Document.CanEdit)
                {
                    throw new McpException("Edit permission required.");
                }
                if (expected != revision)
                {
                    throw new McpException(Conflict);
                }
            }

            Guid clientId = Guid.NewGuid();
            EngineResult response = await engine.RunAsync(state, db.ReplayAsync(request.UserId, state),
                request.ExpectedRevision.HasValue, clientId, request.Action, ct);
            if (request.ExpectedRevision.HasValue)
            {
                BatchInput input = new(clientId, 1, revision, response.Operations);
                if (!await Validator.TryValidateObjectAsync(input, new ValidationContext(input), null, ct))
                {
                    throw new McpException("Invalid workbook update.");
                }
                revision = await mediator.Send(new SubmitBatch(request.UserId, request.DocumentId, input), ct)
                    ?? throw new McpException(Missing);
                if (revision == SubmitBatchHandler.Conflict)
                {
                    throw new McpException(Conflict);
                }
            }
            return new(revision, response.Result);
        }
    }
}
