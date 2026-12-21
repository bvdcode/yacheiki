// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.EntityFrameworkCore.Abstractions;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Net;

namespace Yacheiki.Server.Database
{
    [Table("account_sessions")]
    [Index(nameof(UserId), nameof(CreatedAt))]
    public class AccountSession : BaseEntity<Guid>
    {
        public Guid UserId { get; set; }

        [ForeignKey(nameof(UserId)), DeleteBehavior(DeleteBehavior.Restrict)]
        public User User { get; set; } = null!;

        public SignInMethod Method { get; set; }
        public IPAddress? IpAddress { get; set; }

        [MaxLength(512)]
        public string? UserAgent { get; set; }

        [MaxLength(128)]
        public string? McpClientName { get; set; }

        [ConcurrencyCheck]
        public Guid? McpRefreshTokenId { get; set; }

        public DateTime ExpiresAt { get; set; }
        public DateTime? EndedAt { get; set; }

        public void End(DateTime now)
        {
            EndedAt ??= now;
            McpRefreshTokenId = null;
        }
    }
}
