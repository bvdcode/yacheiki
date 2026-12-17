// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Yacheiki.Server.Controllers
{
    internal class DocumentConflictFilter(ILogger<DocumentConflictFilter> logger) : IExceptionFilter
    {
        public void OnException(ExceptionContext context)
        {
            if (context.Exception is DbUpdateConcurrencyException or
                DbUpdateException { InnerException: PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } })
            {
                logger.LogDebug("Concurrent document update in {Action}", context.ActionDescriptor.DisplayName);
                context.Result = new ConflictResult();
                context.ExceptionHandled = true;
            }
        }
    }
}
