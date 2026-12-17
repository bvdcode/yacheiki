// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;
using System.Data;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Handlers.Auth
{
    internal record ChangePassword(Guid UserId, ChangePasswordInput Input) : IRequest<bool>;

    internal class ChangePasswordHandler(YacheikiDbContext db, IPasswordHasher<User> passwords,
        ILogger<ChangePasswordHandler> logger) : IRequestHandler<ChangePassword, bool>
    {
        public async Task<bool> Handle(ChangePassword request, CancellationToken ct)
        {
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
            User? user = await db.Users.FindAsync([request.UserId], ct);
            if (user?.PasswordHash is not string passwordHash || passwords.VerifyHashedPassword(user, passwordHash, request.Input.CurrentPassword)
                == PasswordVerificationResult.Failed)
            {
                return false;
            }
            user.PasswordHash = passwords.HashPassword(user, request.Input.NewPassword);
            try
            {
                await db.SaveChangesAsync(ct);
                await transaction.CommitAsync(ct);
                return true;
            }
            catch (DbUpdateException exception) when (exception.InnerException is PostgresException
                { SqlState: PostgresErrorCodes.SerializationFailure })
            {
                logger.LogInformation("Rejected a concurrent password change");
                return false;
            }
        }
    }
}
