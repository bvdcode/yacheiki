// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Yacheiki.Server.Models.Requests
{
    public record AccessInput([Required, MaxLength(64)] string Username, [property: JsonRequired] bool? CanEdit);
}
