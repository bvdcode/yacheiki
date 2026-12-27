// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.EntityFrameworkCore.Abstractions;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Yacheiki.Server.Database
{
    [Table("trusted_proxy_settings")]
    public class TrustedProxySetting : BaseEntity<Guid>
    {
        internal static readonly Guid InstanceId = Guid.Parse("d59ba519-bd2c-4c8a-b089-84c732abd737");

        public TrustedProxySetting() { }

        internal TrustedProxySetting(Guid id) => Id = id;

        [Column("network")]
        [MaxLength(64)]
        public string? Network { get; set; }
    }
}
