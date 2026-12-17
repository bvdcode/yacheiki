// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using System.Net;
using Yacheiki.Server.Proxy;

namespace Yacheiki.Server.Handlers.Admin
{
    internal record SaveTrustedProxy(string? Network, IPAddress? ConnectingAddress) : IRequest<TrustedProxySaveResult>;

    internal class SaveTrustedProxyHandler(YacheikiDbContext db, TrustedProxyOptions options)
        : IRequestHandler<SaveTrustedProxy, TrustedProxySaveResult>
    {
        public async Task<TrustedProxySaveResult> Handle(SaveTrustedProxy request, CancellationToken ct)
        {
            string? configured = null;
            if (!string.IsNullOrWhiteSpace(request.Network))
            {
                if (!TrustedProxyConfiguration.TryParse(request.Network.Trim(), out IPNetwork network))
                {
                    return TrustedProxySaveResult.InvalidNetwork;
                }
                if (request.ConnectingAddress is null || !network.Contains(request.ConnectingAddress))
                {
                    return TrustedProxySaveResult.AddressMismatch;
                }
                configured = TrustedProxyConfiguration.Format(network);
            }

            await options.SettingsLock.WaitAsync(ct);
            try
            {
                TrustedProxySetting? setting = await db.TrustedProxySettings.FindAsync([TrustedProxySetting.InstanceId], ct);
                if (setting is null)
                {
                    setting = new TrustedProxySetting(TrustedProxySetting.InstanceId);
                    db.TrustedProxySettings.Add(setting);
                }
                setting.Network = configured;
                await db.SaveChangesAsync(ct);
                options.Refresh(configured);
                return TrustedProxySaveResult.Saved;
            }
            finally
            {
                options.SettingsLock.Release();
            }
        }
    }
}
