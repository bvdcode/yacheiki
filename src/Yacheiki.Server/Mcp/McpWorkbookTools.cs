// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using ModelContextProtocol;
using ModelContextProtocol.Server;
using System.ComponentModel;
using System.Text.Json;
using Yacheiki.Server.Auth;
using Yacheiki.Server.Handlers.Documents;
using Yacheiki.Server.Models.Dto;

namespace Yacheiki.Server.Mcp
{
    [McpServerToolType]
    public class McpWorkbookTools(IMediator mediator, IHttpContextAccessor http)
    {
        private const string OAuthSecurity = "[{\"type\":\"oauth2\",\"scopes\":[\"" + McpRoutes.Scope + "\"]}]";
        private HttpContext Context => http.HttpContext ?? throw new McpException("Sign in to Yacheiki.");
        private Guid UserId => Session.GetUserId(Context.User) ?? throw new McpException("Sign in to Yacheiki.");

        [McpServerTool(Name = "list_documents", ReadOnly = true, Destructive = false, OpenWorld = false)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("List accessible spreadsheets by most recent modification, optionally filtering titles. Returns document IDs, permissions, revision numbers and links.")]
        public async Task<object> ListDocumentsAsync(CancellationToken ct, string? search = null, int offset = 0, int limit = 30)
        {
            if (offset < 0 || limit is < 1 or > 100 || search?.Length > Document.TitleLength || search?.Contains('\0') == true)
            {
                throw new McpException("Provide a valid search, a nonnegative offset and a limit from 1 to 100.");
            }
            DocumentDto[] items = await mediator.Send(new ListDocuments(UserId, search?.Trim(), offset, limit + 1), ct);
            return new { documents = items.Take(limit).Select(DocumentInfo).ToArray(), hasMore = items.Length > limit };
        }

        [McpServerTool(Name = "get_document", ReadOnly = true, Destructive = false, OpenWorld = false)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Get spreadsheet details, link, access rights and current revision by document ID.")]
        public async Task<object> GetDocumentAsync(Guid documentId, CancellationToken ct)
        {
            DocumentDto[] items = await mediator.Send(new ListDocuments(UserId, null, 0, 1, documentId), ct);
            return DocumentInfo(items.SingleOrDefault() ?? throw new McpException("Document not found."));
        }

        [McpServerTool(Name = "create_document", ReadOnly = false, Destructive = false, OpenWorld = false)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Create a private spreadsheet with one blank sheet. Returns the document ID, link and initial revision.")]
        public async Task<object> CreateDocumentAsync(string title, CancellationToken ct)
        {
            Guid id = await mediator.Send(new CreateDocument(UserId, Title(title), null), ct);
            return await GetDocumentAsync(id, ct);
        }

        [McpServerTool(Name = "rename_document", ReadOnly = false, Destructive = false, OpenWorld = false)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Rename a spreadsheet owned by the signed-in user.")]
        public async Task<object> RenameDocumentAsync(Guid documentId, string title, CancellationToken ct)
        {
            if (!await mediator.Send(new RenameDocument(UserId, documentId, Title(title)), ct))
            {
                throw new McpException("Owned document not found.");
            }
            return await GetDocumentAsync(documentId, ct);
        }

        [McpServerTool(Name = "list_sheets", ReadOnly = true, Destructive = false, OpenWorld = false, UseStructuredContent = true)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("List sheet names, used row and column counts and protection flags. Returns the revision required for edits.")]
        public Task<WorkbookResult<SheetInfo[]>> ListSheetsAsync(Guid documentId, CancellationToken ct)
            => RunAsync<SheetInfo[]>(documentId, null, new { kind = "list_sheets" }, ct);

        [McpServerTool(Name = "read_range", ReadOnly = true, Destructive = false, OpenWorld = false, UseStructuredContent = true)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Read up to 1000 cells by exact sheet name and A1 range (A1 or A1:C10). Returns nonblank cells with displayed values, types and original inputs including formulas unless protected.")]
        public Task<WorkbookResult<CellRange>> ReadRangeAsync(Guid documentId, string sheet, string range, CancellationToken ct)
            => RunAsync<CellRange>(documentId, null, new { kind = "read_range", sheet, range }, ct);

        [McpServerTool(Name = "find_cells", ReadOnly = true, Destructive = false, OpenWorld = false, UseStructuredContent = true)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Find displayed values on one sheet by case-insensitive substring. Limit 1 to 100.")]
        public Task<WorkbookResult<CellMatches>> FindCellsAsync(
            Guid documentId, string sheet, string query, CancellationToken ct, int offset = 0, int limit = 50)
            => RunAsync<CellMatches>(documentId, null, new { kind = "find_cells", sheet, query, offset, limit }, ct);

        [McpServerTool(Name = "write_cells", ReadOnly = false, Destructive = true, OpenWorld = false, UseStructuredContent = true)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Set 1 to 1000 cells atomically. Each needs an A1 address and string input (text, number, or formula starting with =). Overwrites existing contents.")]
        public Task<WorkbookResult<WrittenCells>> WriteCellsAsync(
            Guid documentId, long expectedRevision, string sheet, CellEdit[] cells, CancellationToken ct)
            => RunAsync<WrittenCells>(documentId, expectedRevision, new { kind = "write_cells", sheet, cells }, ct);

        [McpServerTool(Name = "clear_range", ReadOnly = false, Destructive = true, OpenWorld = false, UseStructuredContent = true)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Clear contents in an A1 range of up to 1000 cells, keeping formatting.")]
        public Task<WorkbookResult<ClearedRange>> ClearRangeAsync(
            Guid documentId, long expectedRevision, string sheet, string range, CancellationToken ct)
            => RunAsync<ClearedRange>(documentId, expectedRevision, new { kind = "clear_range", sheet, range }, ct);

        [McpServerTool(Name = "add_sheet", ReadOnly = false, Destructive = false, OpenWorld = false, UseStructuredContent = true)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Add an empty sheet with a unique name up to 31 characters.")]
        public Task<WorkbookResult<SheetInfo[]>> AddSheetAsync(
            Guid documentId, long expectedRevision, string name, CancellationToken ct)
            => RunAsync<SheetInfo[]>(documentId, expectedRevision, new { kind = "add_sheet", name }, ct);

        [McpServerTool(Name = "rename_sheet", ReadOnly = false, Destructive = false, OpenWorld = false, UseStructuredContent = true)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Rename a sheet. Use its exact current name and a unique new name up to 31 characters.")]
        public Task<WorkbookResult<SheetInfo[]>> RenameSheetAsync(
            Guid documentId, long expectedRevision, string sheet, string name, CancellationToken ct)
            => RunAsync<SheetInfo[]>(documentId, expectedRevision, new { kind = "rename_sheet", sheet, name }, ct);

        [McpServerTool(Name = "duplicate_sheet", ReadOnly = false, Destructive = false, OpenWorld = false, UseStructuredContent = true)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Duplicate a sheet with its contents.")]
        public Task<WorkbookResult<SheetInfo[]>> DuplicateSheetAsync(
            Guid documentId, long expectedRevision, string sheet, CancellationToken ct)
            => RunAsync<SheetInfo[]>(documentId, expectedRevision, new { kind = "duplicate_sheet", sheet }, ct);

        [McpServerTool(Name = "delete_sheet", ReadOnly = false, Destructive = true, OpenWorld = false, UseStructuredContent = true)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Remove the named sheet including all its data.")]
        public Task<WorkbookResult<SheetInfo[]>> DeleteSheetAsync(
            Guid documentId, long expectedRevision, string sheet, CancellationToken ct)
            => RunAsync<SheetInfo[]>(documentId, expectedRevision, new { kind = "delete_sheet", sheet }, ct);

        [McpServerTool(Name = "insert_rows", ReadOnly = false, Destructive = false, OpenWorld = false, UseStructuredContent = true)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Insert up to 1000 rows starting at the one-based row number.")]
        public Task<WorkbookResult<ChangedSpan>> InsertRowsAsync(
            Guid documentId, long expectedRevision, string sheet, int start, int count, CancellationToken ct)
            => RunAsync<ChangedSpan>(documentId, expectedRevision, new { kind = "insert_rows", sheet, start, count }, ct);

        [McpServerTool(Name = "delete_rows", ReadOnly = false, Destructive = true, OpenWorld = false, UseStructuredContent = true)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Delete up to 1000 rows starting at the one-based row number.")]
        public Task<WorkbookResult<ChangedSpan>> DeleteRowsAsync(
            Guid documentId, long expectedRevision, string sheet, int start, int count, CancellationToken ct)
            => RunAsync<ChangedSpan>(documentId, expectedRevision, new { kind = "delete_rows", sheet, start, count }, ct);

        [McpServerTool(Name = "insert_columns", ReadOnly = false, Destructive = false, OpenWorld = false, UseStructuredContent = true)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Insert up to 1000 columns starting at the one-based column number.")]
        public Task<WorkbookResult<ChangedSpan>> InsertColumnsAsync(
            Guid documentId, long expectedRevision, string sheet, int start, int count, CancellationToken ct)
            => RunAsync<ChangedSpan>(documentId, expectedRevision, new { kind = "insert_columns", sheet, start, count }, ct);

        [McpServerTool(Name = "delete_columns", ReadOnly = false, Destructive = true, OpenWorld = false, UseStructuredContent = true)]
        [McpMeta("securitySchemes", JsonValue = OAuthSecurity)]
        [Description("Delete up to 1000 columns starting at the one-based column number.")]
        public Task<WorkbookResult<ChangedSpan>> DeleteColumnsAsync(
            Guid documentId, long expectedRevision, string sheet, int start, int count, CancellationToken ct)
            => RunAsync<ChangedSpan>(documentId, expectedRevision, new { kind = "delete_columns", sheet, start, count }, ct);

        private async Task<WorkbookResult<T>> RunAsync<T>(Guid id, long? revision, object action, CancellationToken ct)
        {
            JsonElement command = JsonSerializer.SerializeToElement(action, JsonSerializerOptions.Web);
            WorkbookResult<JsonElement> response = await mediator.Send(new RunWorkbook(UserId, id, revision, command), ct);
            T result = response.Result.Deserialize<T>(JsonSerializerOptions.Web)
                ?? throw new McpException("Invalid workbook response.");
            return new(response.Revision, result);
        }

        private object DocumentInfo(DocumentDto item) => new
        {
            documentId = item.Id, item.Title, item.Owner, item.IsOwner, item.CanEdit, item.Revision, item.Modified,
            url = $"{McpProtocol.Origin(Context.Request)}/documents/{item.Id}",
        };

        private static string Title(string title)
        {
            if (string.IsNullOrWhiteSpace(title) || title.Length > Document.TitleLength || title.Contains('\0'))
            {
                throw new McpException($"Provide a title of 1 to {Document.TitleLength} characters.");
            }
            return title.Trim();
        }
    }
}
