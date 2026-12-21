// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Models.Dto;

namespace Yacheiki.Server.Models.Dto
{
    public class AccountSessionDto : BaseDto<Guid>
    {
        public DateTime SignedInAt { get; init; }
        public SignInMethod Method { get; init; }
        public string? IpAddress { get; init; }
        public string? UserAgent { get; init; }
        public string? McpClientName { get; init; }
        public bool IsCurrent { get; init; }
    }
}
