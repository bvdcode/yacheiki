// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Hubs
{
    public readonly record struct WorkbookCursor(int Sheet, int R0, int C0, int R1, int C1)
    {
        private const int MaxRows = 1_048_576;
        private const int MaxColumns = 16_384;

        internal bool IsValid => Sheet >= 0 && R0 >= 0 && R0 <= R1 && R1 < MaxRows
            && C0 >= 0 && C0 <= C1 && C1 < MaxColumns;
    }
}
