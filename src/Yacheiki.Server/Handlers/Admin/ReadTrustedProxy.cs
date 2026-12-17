// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using System.Net;
using Yacheiki.Server.Models.Dto;
using Yacheiki.Server.Proxy;

namespace Yacheiki.Server.Handlers.Admin
{
    internal record ReadTrustedProxy(IPAddress? ConnectingAddress) : IRequest<TrustedProxySettingsDto>;

    internal class ReadTrustedProxyHandler(TrustedProxyOptions options) : IRequestHandler<ReadTrustedProxy, TrustedProxySettingsDto>
    {
        public Task<TrustedProxySettingsDto> Handle(ReadTrustedProxy request, CancellationToken ct)
        {
            return Task.FromResult(new TrustedProxySettingsDto(options.Current.Network, request.ConnectingAddress?.ToString()));
        }
    }
}
