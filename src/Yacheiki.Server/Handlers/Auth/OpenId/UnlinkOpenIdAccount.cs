// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Auth;

namespace Yacheiki.Server.Handlers.Auth.OpenId
{
    internal record UnlinkOpenIdAccount(Guid UserId) : IRequest<bool>;

    internal class UnlinkOpenIdAccountHandler(YacheikiDbContext db, OpenIdOptions options,
        ILogger<UnlinkOpenIdAccountHandler> logger)
        : IRequestHandler<UnlinkOpenIdAccount, bool>
    {
        public async Task<bool> Handle(UnlinkOpenIdAccount request, CancellationToken ct)
        {
            await options.SettingsLock.WaitAsync(ct);
            try
            {
                OpenIdProvider? provider = await db.OpenIdProviders.AsNoTracking().SingleOrDefaultAsync(ct);
                if (provider is null)
                {
                    return true;
                }

                ExternalIdentity? identity = await db.ExternalIdentities.Include(link => link.User).SingleOrDefaultAsync(
                    link => link.UserId == request.UserId && link.Issuer == provider.Issuer, ct);
                if (identity is null)
                {
                    return true;
                }
                if (identity.User.PasswordHash is null || provider.DisablePasswordSignIn)
                {
                    return false;
                }

                db.ExternalIdentities.Remove(identity);
                await db.SaveChangesAsync(ct);
                return true;
            }
            catch (DbUpdateConcurrencyException)
            {
                logger.LogInformation("Another request already removed the OpenID account link");
                return true;
            }
            finally
            {
                options.SettingsLock.Release();
            }
        }
    }
}
