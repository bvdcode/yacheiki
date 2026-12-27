// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.ComponentModel.DataAnnotations;
using System.Text.Json;

namespace Yacheiki.Server.Models.Requests
{
    public record CreateDocumentInput([Required, MaxLength(Document.TitleLength)] string Title, [WorkbookSnapshot] JsonElement? Snapshot);
}
