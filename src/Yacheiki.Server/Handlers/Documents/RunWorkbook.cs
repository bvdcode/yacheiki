// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using ModelContextProtocol;
using System.ComponentModel.DataAnnotations;
using System.Runtime.CompilerServices;
using System.Text.Json;
using Yacheiki.Server.Mcp;
using Yacheiki.Server.Models;
using Yacheiki.Server.Models.Dto;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Handlers.Documents
{
    internal record RunWorkbook(Guid UserId, Guid DocumentId, long? ExpectedRevision, JsonElement Action)
        : IRequest<WorkbookResult<JsonElement>>;

    internal class RunWorkbookHandler(IMediator mediator, RecalcEngine engine) : IRequestHandler<RunWorkbook, WorkbookResult<JsonElement>>
    {
        private const int MaxHistoryCharacters = 32 * 1024 * 1024;
        private const string Conflict = "Document changed. Read it again before editing.";
        private const string Missing = "Document not found or access denied.";

        public async Task<WorkbookResult<JsonElement>> Handle(RunWorkbook request, CancellationToken ct)
        {
            DocumentState state = await ReadAsync(request, null, ct);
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
            EngineResult response = await engine.RunAsync(state, HistoryAsync(request, state),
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

        private async Task<DocumentState> ReadAsync(RunWorkbook request, long? after, CancellationToken ct)
            => await mediator.Send(new ReadDocument(request.UserId, request.DocumentId, after), ct)
                ?? throw new McpException(Missing);

        private async IAsyncEnumerable<BatchDto> HistoryAsync(RunWorkbook request, DocumentState page,
            [EnumeratorCancellation] CancellationToken ct = default)
        {
            long target = page.Document.Revision;
            long revision = page.SnapshotRevision;
            long remaining = MaxHistoryCharacters;
            while (revision < target)
            {
                if (page.Batches.Length == 0)
                {
                    throw new McpException(Conflict);
                }
                foreach (BatchDto batch in page.Batches)
                {
                    if (batch.Revision != revision + 1)
                    {
                        throw new McpException(Conflict);
                    }
                    revision = batch.Revision;
                    remaining -= batch.Operations.Length;
                    if (remaining < 0)
                    {
                        throw new McpException("Change history is too large. Open the document in the editor to refresh its snapshot.");
                    }
                    yield return batch;
                    if (revision == target)
                    {
                        yield break;
                    }
                }
                page = await ReadAsync(request, revision, ct);
            }
        }
    }
}
