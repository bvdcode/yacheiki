// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.EntityFrameworkCore.Abstractions;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations.Schema;

namespace Yacheiki.Server.Database
{
    [Table("document_batches")]
    [Index(nameof(DocumentId), nameof(Revision), IsUnique = true)]
    [Index(nameof(DocumentId), nameof(AuthorId), nameof(GuestId), nameof(ClientId), nameof(Sequence), IsUnique = true)]
    public class DocumentBatch : BaseEntity<Guid>
    {
        public DocumentBatch() { }
        internal DocumentBatch(Guid id) => Id = id;

        public Guid DocumentId { get; set; }
        [ForeignKey(nameof(DocumentId)), DeleteBehavior(DeleteBehavior.Restrict)]
        public Document Document { get; set; } = null!;
        public Guid? AuthorId { get; set; }
        [ForeignKey(nameof(AuthorId)), DeleteBehavior(DeleteBehavior.Restrict)]
        public User? Author { get; set; }
        public Guid? GuestId { get; set; }
        public Guid ClientId { get; set; }
        public long Sequence { get; set; }
        public long Revision { get; set; }
        public string Operations { get; set; } = null!;
    }
}
