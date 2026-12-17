// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Handlers.Admin
{
    internal enum TrustedProxySaveResult
    {
        Saved,
        InvalidNetwork,
        AddressMismatch,
    }
}
