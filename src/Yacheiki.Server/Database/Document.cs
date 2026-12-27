// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.EntityFrameworkCore.Abstractions;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json;

namespace Yacheiki.Server.Database
{
    [Table("documents")]
    public class Document : BaseEntity<Guid>
    {
        public Document() { }
        internal Document(Guid id) => Id = id;

        public const int TitleLength = 200;

        [Column("owner_id")]
        public Guid OwnerId { get; set; }

        [ForeignKey(nameof(OwnerId)), DeleteBehavior(DeleteBehavior.Restrict)]
        public User Owner { get; set; } = null!;

        [Column("title")]
        [MaxLength(TitleLength)]
        public string Title { get; set; } = null!;

        [Column("revision")]
        [ConcurrencyCheck]
        public long Revision { get; set; }

        [Column("snapshot_revision")]
        public long SnapshotRevision { get; set; }

        [Column("snapshot")]
        public JsonElement? Snapshot { get; set; }

        [Column("view_link_id")]
        public Guid? ViewLinkId { get; set; }

        [Column("edit_link_id")]
        public Guid? EditLinkId { get; set; }
        public ICollection<DocumentAccess> Members { get; set; } = [];
    }
}
