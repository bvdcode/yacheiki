// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Models.Dto;

namespace Yacheiki.Server.Models.Dto
{
    public class DocumentDto : BaseDto<Guid>
    {
        public required string Title { get; init; }
        public required string Owner { get; init; }
        public required bool IsOwner { get; init; }
        public required bool CanEdit { get; init; }
        public required long Revision { get; init; }
        public required DateTime Modified { get; init; }
    }
}
