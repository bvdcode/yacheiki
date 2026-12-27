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
        [Column("user_id")]
        public Guid UserId { get; set; }

        [ForeignKey(nameof(UserId)), DeleteBehavior(DeleteBehavior.Restrict)]
        public User User { get; set; } = null!;

        [Column("method")]
        public SignInMethod Method { get; set; }

        [Column("ip_address")]
        public IPAddress? IpAddress { get; set; }

        [Column("user_agent")]
        [MaxLength(512)]
        public string? UserAgent { get; set; }

        [Column("mcp_client_name")]
        [MaxLength(128)]
        public string? McpClientName { get; set; }

        [Column("mcp_refresh_token_id")]
        [ConcurrencyCheck]
        public Guid? McpRefreshTokenId { get; set; }

        [Column("expires_at")]
        public DateTime ExpiresAt { get; set; }

        [Column("ended_at")]
        public DateTime? EndedAt { get; set; }

        public void End(DateTime now)
        {
            EndedAt ??= now;
            McpRefreshTokenId = null;
        }
    }
}
