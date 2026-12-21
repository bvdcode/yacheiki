// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.ComponentModel.DataAnnotations;

namespace Yacheiki.Server.Models.Requests
{
    public record McpConsentInput([Required, StringLength(8192)] string Request, bool Approved);
}
