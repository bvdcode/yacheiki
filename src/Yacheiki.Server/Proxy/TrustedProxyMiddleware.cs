// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Net;

namespace Yacheiki.Server.Proxy
{
    internal class TrustedProxyMiddleware(RequestDelegate next, TrustedProxyOptions options)
    {
        private static readonly object ConnectingAddressKey = new();

        public Task InvokeAsync(HttpContext context)
        {
            if (context.Connection.RemoteIpAddress is IPAddress address)
            {
                context.Items[ConnectingAddressKey] = TrustedProxyConfiguration.Normalize(address);
            }
            options.Current.Forwarder?.ApplyForwarders(context);
            return next(context);
        }

        public static IPAddress? ConnectingAddress(HttpContext context)
        {
            return context.Items.TryGetValue(ConnectingAddressKey, out object? address) ? address as IPAddress : null;
        }
    }
}
