// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Models.Dto;

namespace Yacheiki.Server.Models.Dto
{
    public class BatchDto : BaseDto<Guid>
    {
        public required long Revision { get; init; }
        public required Guid ClientId { get; init; }
        public required long Sequence { get; init; }
        public required string Operations { get; init; }
    }
}
