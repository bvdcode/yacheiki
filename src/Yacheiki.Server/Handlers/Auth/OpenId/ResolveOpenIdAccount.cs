// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;

namespace Yacheiki.Server.Handlers.Auth.OpenId
{
    internal record ResolveOpenIdAccount(Guid Revision, string Issuer, string Subject, Guid? LinkUserId,
        string? PictureUrl, string? Username)
        : IRequest<User?>;

    internal class ResolveOpenIdAccountHandler(YacheikiDbContext db, ILogger<ResolveOpenIdAccountHandler> logger)
        : IRequestHandler<ResolveOpenIdAccount, User?>
    {
        public async Task<User?> Handle(ResolveOpenIdAccount request, CancellationToken ct)
        {
            for (int attempt = 0; attempt < 2; attempt++)
            {
                try
                {
                    return await ResolveAsync(request, ct);
                }
                catch (DbUpdateException exception) when (exception.InnerException is PostgresException
                    { SqlState: PostgresErrorCodes.UniqueViolation })
                {
                    logger.LogInformation("OpenID account provisioning or linking conflicted with another request");
                    db.ChangeTracker.Clear();
                }
                catch (DbUpdateConcurrencyException)
                {
                    logger.LogInformation("Another request already removed the OpenID account link");
                    return null;
                }
            }
            return null;
        }

        private async Task<User?> ResolveAsync(ResolveOpenIdAccount request, CancellationToken ct)
        {
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(ct);
            bool? allowRegistration = await db.OpenIdProviders
                .Where(provider => provider.Enabled && provider.Revision == request.Revision && provider.Issuer == request.Issuer)
                .Select(provider => (bool?)provider.AllowRegistration)
                .SingleOrDefaultAsync(ct);
            if (allowRegistration is null)
            {
                return null;
            }

            ExternalIdentity? identity = await db.ExternalIdentities.Include(link => link.User)
                .SingleOrDefaultAsync(link => link.Issuer == request.Issuer && link.Subject == request.Subject, ct);
            if (identity is not null)
            {
                if (request.LinkUserId is not null && request.LinkUserId != identity.UserId)
                {
                    return null;
                }
                if (identity.PictureUrl == request.PictureUrl)
                {
                    return identity.User;
                }
            }
            else
            {
                User? user;
                if (request.LinkUserId is Guid userId)
                {
                    user = await FindLinkableUserAsync(userId, request.Issuer, ct);
                }
                else if (allowRegistration.Value)
                {
                    user = await CreateUserAsync(request.Username, ct);
                }
                else
                {
                    return null;
                }

                if (user is null)
                {
                    return null;
                }

                identity = new ExternalIdentity
                {
                    User = user,
                    Issuer = request.Issuer,
                    Subject = request.Subject,
                };
                db.ExternalIdentities.Add(identity);
            }

            identity.PictureUrl = request.PictureUrl;
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return identity.User;
        }

        private Task<User?> FindLinkableUserAsync(Guid userId, string issuer, CancellationToken ct)
        {
            return db.Users.SingleOrDefaultAsync(user => user.Id == userId
                && !db.ExternalIdentities.Any(link => link.UserId == userId && link.Issuer == issuer), ct);
        }

        private async Task<User> CreateUserAsync(string? usernameClaim, CancellationToken ct)
        {
            const int maxUsernameLength = 64;
            string? username = usernameClaim?.Trim();
            if (username is not { Length: > 0 and <= maxUsernameLength } || username.Any(char.IsControl))
            {
                username = NewUsername("openid");
            }
            string normalized = username.ToUpperInvariant();
            if (await db.Users.AnyAsync(user => user.NormalizedUsername == normalized, ct))
            {
                username = NewUsername(username.Length <= maxUsernameLength - 13 ? username : "openid");
                normalized = username.ToUpperInvariant();
            }
            User created = new() { Username = username, NormalizedUsername = normalized, IsAdmin = false };
            db.Users.Add(created);
            return created;
        }

        private static string NewUsername(string prefix) => prefix + "-" + Guid.NewGuid().ToString("N")[..12];
    }
}
