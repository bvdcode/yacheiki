// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.EntityFrameworkCore;
using Yacheiki.Server.Auth;
using Yacheiki.Server.Proxy;

namespace Yacheiki.Server.Services
{
    internal class AccountStartup(IServiceScopeFactory scopes, OpenIdOptions openId, TrustedProxyOptions proxy,
        IConfiguration configuration) : IHostedService
    {
        public async Task StartAsync(CancellationToken ct)
        {
            await using AsyncServiceScope scope = scopes.CreateAsyncScope();
            YacheikiDbContext db = scope.ServiceProvider.GetRequiredService<YacheikiDbContext>();
            await db.Database.MigrateAsync(ct);

            OpenIdProvider? provider = await db.OpenIdProviders.AsNoTracking().SingleOrDefaultAsync(ct);
            openId.Refresh(provider);

            TrustedProxySetting? trustedProxy = await db.TrustedProxySettings.AsNoTracking().SingleOrDefaultAsync(ct);
            proxy.Refresh(trustedProxy is null ? configuration["YACHEIKI_TRUSTED_PROXY_NETWORK"] : trustedProxy.Network);
        }

        public Task StopAsync(CancellationToken cancellationToken)
        {
            return Task.CompletedTask;
        }
    }
}
