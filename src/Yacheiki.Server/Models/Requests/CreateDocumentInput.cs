// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.ComponentModel.DataAnnotations;

namespace Yacheiki.Server.Models.Requests
{
    public record CreateDocumentInput([Required, MaxLength(Document.TitleLength)] string Title, [WorkbookSnapshot] byte[]? Snapshot);
}
