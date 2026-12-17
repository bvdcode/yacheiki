// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Yacheiki.Server.Database;

namespace Yacheiki.Tests
{
    internal class PauseDocumentSave : SaveChangesInterceptor
    {
        public Func<Task>? BeforeRevisionWrite { get; set; }

        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData,
            InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (BeforeRevisionWrite is { } beforeWrite && eventData.Context is YacheikiDbContext db &&
                db.ChangeTracker.Entries<Document>().Any(e => e.State == EntityState.Modified && e.Property(d => d.Revision).IsModified))
            {
                BeforeRevisionWrite = null;
                await beforeWrite();
            }
            return result;
        }
    }
}
