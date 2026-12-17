// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Models.Dto;

namespace Yacheiki.Server.Models.Dto
{
    public class MemberDto : BaseDto<Guid>
    {
        public required string Username { get; init; }
        public required bool CanEdit { get; init; }
    }
}
