// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Models
{
    internal record OpenIdConfiguration(
        Guid Revision,
        string Issuer,
        string ClientId,
        string ProtectedClientSecret,
        string CallbackUrl);
}
