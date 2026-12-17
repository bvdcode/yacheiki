// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Yacheiki.Server.Auth;
using Yacheiki.Server.Handlers.Admin;
using Yacheiki.Server.Models.Dto;
using Yacheiki.Server.Models.Requests;
using Yacheiki.Server.Proxy;

namespace Yacheiki.Server.Controllers
{
    [ApiController]
    [Route("api/admin/trusted-proxy")]
    [Authorize(Roles = Session.AdminRole)]
    [AutoValidateAntiforgeryToken]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public class AdminTrustedProxyController(IMediator mediator) : ControllerBase
    {
        [HttpGet]
        public Task<TrustedProxySettingsDto> GetAsync(CancellationToken ct)
        {
            return mediator.Send(new ReadTrustedProxy(TrustedProxyMiddleware.ConnectingAddress(HttpContext)), ct);
        }

        [HttpPut]
        public async Task<IActionResult> PutAsync(TrustedProxySettingsInput input, CancellationToken ct)
        {
            TrustedProxySaveResult result = await mediator.Send(new SaveTrustedProxy(input.Network,
                TrustedProxyMiddleware.ConnectingAddress(HttpContext)), ct);
            return result switch
            {
                TrustedProxySaveResult.Saved => NoContent(),
                TrustedProxySaveResult.InvalidNetwork => BadRequest(),
                TrustedProxySaveResult.AddressMismatch => Conflict(),
                _ => throw new InvalidOperationException($"Unexpected trusted proxy result: {result}.")
            };
        }
    }
}
