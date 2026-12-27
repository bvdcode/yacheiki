// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.EntityFrameworkCore.Abstractions;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations.Schema;

namespace Yacheiki.Server.Database
{
    [Table("document_access")]
    [Index(nameof(DocumentId), nameof(UserId), IsUnique = true)]
    public class DocumentAccess : BaseEntity<Guid>
    {
        [Column("document_id")]
        public Guid DocumentId { get; set; }
        [ForeignKey(nameof(DocumentId)), DeleteBehavior(DeleteBehavior.Restrict)]
        public Document Document { get; set; } = null!;
        [Column("user_id")]
        public Guid UserId { get; set; }
        [ForeignKey(nameof(UserId)), DeleteBehavior(DeleteBehavior.Restrict)]
        public User User { get; set; } = null!;
        [Column("can_edit")]
        public bool CanEdit { get; set; }
    }
}
