// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.Options;
using System.Net;
using IPNetwork = System.Net.IPNetwork;

namespace Yacheiki.Server.Proxy
{
    internal class TrustedProxyConfiguration(IPNetwork? network, ILoggerFactory loggerFactory)
    {
        public string? Network { get; } = Format(network);

        public ForwardedHeadersMiddleware? Forwarder { get; } = network is IPNetwork trusted
            ? CreateForwarder(trusted, loggerFactory) : null;

        public static IPAddress Normalize(IPAddress address) => address.IsIPv4MappedToIPv6 ? address.MapToIPv4() : address;

        public static bool TryParse(string input, out IPNetwork network)
        {
            if (IPAddress.TryParse(input, out IPAddress? address))
            {
                address = Normalize(address);
                network = new IPNetwork(address, address.GetAddressBytes().Length * 8);
                return !address.Equals(IPAddress.Any) && !address.Equals(IPAddress.IPv6Any);
            }
            return IPNetwork.TryParse(input, out network) && network.PrefixLength > 0 && !network.BaseAddress.IsIPv4MappedToIPv6;
        }

        public static string? Format(IPNetwork? network)
        {
            if (network is not IPNetwork value)
            {
                return null;
            }
            return value.PrefixLength == value.BaseAddress.GetAddressBytes().Length * 8
                ? value.BaseAddress.ToString() : value.ToString();
        }

        private static ForwardedHeadersMiddleware CreateForwarder(IPNetwork network, ILoggerFactory loggerFactory)
        {
            ForwardedHeadersOptions options = new()
            {
                ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto,
                ForwardLimit = 1,
            };
            options.KnownProxies.Clear();
            options.KnownIPNetworks.Clear();
            options.KnownIPNetworks.Add(network);
            return new ForwardedHeadersMiddleware(_ => Task.CompletedTask, loggerFactory, Options.Create(options));
        }
    }
}
