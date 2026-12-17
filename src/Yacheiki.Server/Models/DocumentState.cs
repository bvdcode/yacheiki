// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Yacheiki.Server.Models.Dto;

namespace Yacheiki.Server.Models
{
    internal record DocumentState(DocumentDto Document, byte[]? Snapshot, long SnapshotRevision, BatchDto[] Batches);
}
