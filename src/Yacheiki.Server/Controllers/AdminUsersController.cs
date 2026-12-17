// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Yacheiki.Server.Auth;
using Yacheiki.Server.Handlers.Admin;
using Yacheiki.Server.Models.Requests;

namespace Yacheiki.Server.Controllers
{
    [ApiController, Authorize(Roles = Session.AdminRole), AutoValidateAntiforgeryToken]
    [Route("api/admin/users")]
    public class AdminUsersController(IMediator mediator) : ControllerBase
    {
        [HttpPost]
        public async Task<IActionResult> CreateAsync(InitialAdminInput input, CancellationToken ct)
            => await mediator.Send(new CreateLocalUser(input), ct) ? NoContent() : Conflict();
    }
}
