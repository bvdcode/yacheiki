// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.ComponentModel.DataAnnotations;

namespace Yacheiki.Server.Models.Requests
{
    public record SnapshotInput([Range(1, long.MaxValue)] long Revision, [Required, WorkbookSnapshot] byte[] Snapshot);
}
