// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.EntityFrameworkCore.Abstractions;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Yacheiki.Server.Database
{
    [Table("documents")]
    public class Document : BaseEntity<Guid>
    {
        public Document() { }
        internal Document(Guid id) => Id = id;

        public const int TitleLength = 200;
        public Guid OwnerId { get; set; }

        [ForeignKey(nameof(OwnerId)), DeleteBehavior(DeleteBehavior.Restrict)]
        public User Owner { get; set; } = null!;

        [MaxLength(TitleLength)]
        public string Title { get; set; } = null!;
        [ConcurrencyCheck]
        public long Revision { get; set; }
        public long SnapshotRevision { get; set; }
        public byte[]? Snapshot { get; set; }
        public Guid? ViewLinkId { get; set; }
        public Guid? EditLinkId { get; set; }
        public ICollection<DocumentAccess> Members { get; set; } = [];
    }
}
