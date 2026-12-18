// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Yacheiki.Server.Controllers
{
    [AttributeUsage(AttributeTargets.Method)]
    public class CompressDocumentAttribute : Attribute
    {
        public static bool AppliesTo(HttpContext context)
            => context.GetEndpoint()?.Metadata.GetMetadata<CompressDocumentAttribute>() is not null;
    }
}
