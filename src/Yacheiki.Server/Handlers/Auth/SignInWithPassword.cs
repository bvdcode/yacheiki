// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Handlers.Auth
{
    internal record SignInWithPassword(Credentials Input) : IRequest<User?>;

    internal class SignInWithPasswordHandler(YacheikiDbContext db, IPasswordHasher<User> passwords) : IRequestHandler<SignInWithPassword, User?>
    {
        public async Task<User?> Handle(SignInWithPassword request, CancellationToken ct)
        {
            string username = request.Input.Username.Trim();
            if (username.Length == 0 || username.Contains('\0')
                || await db.OpenIdProviders.AnyAsync(provider => provider.DisablePasswordSignIn, ct))
            {
                return null;
            }

            string normalizedUsername = username.ToUpperInvariant();
            User? user = await db.Users.SingleOrDefaultAsync(user => user.NormalizedUsername == normalizedUsername, ct);
            if (user?.PasswordHash is not string passwordHash)
            {
                return null;
            }
            PasswordVerificationResult result = passwords.VerifyHashedPassword(
                user, passwordHash, request.Input.Password);
            if (result == PasswordVerificationResult.Failed)
            {
                return null;
            }
            if (result == PasswordVerificationResult.SuccessRehashNeeded)
            {
                user.PasswordHash = passwords.HashPassword(user, request.Input.Password);
                await db.SaveChangesAsync(ct);
            }
            return user;
        }
    }
}
