// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.EntityFrameworkCore.Database;
using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Yacheiki.Server.Database
{
    public class YacheikiDbContext(DbContextOptions<YacheikiDbContext> options)
        : AuditedDbContext(options), IDataProtectionKeyContext
    {
        public DbSet<Document> Documents => Set<Document>();
        public DbSet<DocumentAccess> DocumentAccess => Set<DocumentAccess>();
        public DbSet<DocumentBatch> DocumentBatches => Set<DocumentBatch>();
        public DbSet<User> Users => Set<User>();
        public DbSet<AccountSession> AccountSessions => Set<AccountSession>();
        public DbSet<TrustedProxySetting> TrustedProxySettings => Set<TrustedProxySetting>();
        public DbSet<OpenIdProvider> OpenIdProviders => Set<OpenIdProvider>();
        public DbSet<ExternalIdentity> ExternalIdentities => Set<ExternalIdentity>();
        public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();
    }
}
