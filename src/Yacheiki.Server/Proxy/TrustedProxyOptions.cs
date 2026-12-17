// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Net;

namespace Yacheiki.Server.Proxy
{
    internal class TrustedProxyOptions(ILoggerFactory loggerFactory)
    {
        private TrustedProxyConfiguration _current = new(null, loggerFactory);

        public TrustedProxyConfiguration Current => Volatile.Read(ref _current);
        public SemaphoreSlim SettingsLock { get; } = new(1, 1);

        public void Refresh(string? value)
        {
            IPNetwork? network = null;
            if (!string.IsNullOrWhiteSpace(value))
            {
                if (!TrustedProxyConfiguration.TryParse(value.Trim(), out IPNetwork parsed))
                {
                    throw new InvalidOperationException("The trusted proxy must be an IP address or CIDR network.");
                }
                network = parsed;
            }
            Volatile.Write(ref _current, new TrustedProxyConfiguration(network, loggerFactory));
        }
    }
}
