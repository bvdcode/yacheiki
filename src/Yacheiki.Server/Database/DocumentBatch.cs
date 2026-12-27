// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.EntityFrameworkCore.Abstractions;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations.Schema;

namespace Yacheiki.Server.Database
{
    [Table("document_batches")]
    [Index(nameof(DocumentId), nameof(Revision), IsUnique = true)]
    [Index(nameof(DocumentId), nameof(ClientId), nameof(Sequence), IsUnique = true)]
    public class DocumentBatch : BaseEntity<Guid>
    {
        public DocumentBatch() { }
        internal DocumentBatch(Guid id) => Id = id;

        [Column("document_id")]
        public Guid DocumentId { get; set; }
        [ForeignKey(nameof(DocumentId)), DeleteBehavior(DeleteBehavior.Restrict)]
        public Document Document { get; set; } = null!;
        [Column("author_id")]
        public Guid? AuthorId { get; set; }
        [ForeignKey(nameof(AuthorId)), DeleteBehavior(DeleteBehavior.Restrict)]
        public User? Author { get; set; }
        [Column("guest_id")]
        public Guid? GuestId { get; set; }

        [Column("client_id")]
        public Guid ClientId { get; set; }

        [Column("sequence")]
        public long Sequence { get; set; }

        [Column("revision")]
        public long Revision { get; set; }

        [Column("operations")]
        public string Operations { get; set; } = null!;
    }
}
