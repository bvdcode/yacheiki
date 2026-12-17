// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using Npgsql;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Handlers.Admin
{
    internal record CreateLocalUser(InitialAdminInput Input) : IRequest<bool>;

    internal class CreateLocalUserHandler(YacheikiDbContext db, IPasswordHasher<User> passwords,
        ILogger<CreateLocalUserHandler> logger) : IRequestHandler<CreateLocalUser, bool>
    {
        public async Task<bool> Handle(CreateLocalUser request, CancellationToken ct)
        {
            string username = request.Input.Username;
            User user = new() { Username = username, NormalizedUsername = username.ToUpperInvariant() };
            user.PasswordHash = passwords.HashPassword(user, request.Input.Password);
            db.Users.Add(user);
            try
            {
                await db.SaveChangesAsync(ct);
                return true;
            }
            catch (DbUpdateException error) when (error.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                logger.LogInformation("Account name already in use");
                return false;
            }
        }
    }
}
