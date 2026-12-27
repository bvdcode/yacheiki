// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Yacheiki.Server.Models.Dto;
using System.Text.Json;

namespace Yacheiki.Server.Models
{
    internal record DocumentState(DocumentDto Document, JsonElement? Snapshot, long SnapshotRevision, BatchDto[] Batches);
}
