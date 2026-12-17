// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace Yacheiki.Server.Hubs
{
    [Authorize]
    public class DocumentHub : Hub<IDocumentClient>
    {
    }
}
