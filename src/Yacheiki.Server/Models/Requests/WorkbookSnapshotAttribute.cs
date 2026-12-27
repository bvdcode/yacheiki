// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.ComponentModel.DataAnnotations;
using System.Text;
using System.Text.Json;

namespace Yacheiki.Server.Models.Requests
{
    [AttributeUsage(AttributeTargets.Parameter | AttributeTargets.Property)]
    public class WorkbookSnapshotAttribute : ValidationAttribute
    {
        public const int RequestLimit = 24 * 1024 * 1024;
        private const int SnapshotLimit = 16 * 1024 * 1024;

        public override bool IsValid(object? value)
        {
            if (value is null)
            {
                return true;
            }
            if (value is not JsonElement model || model.ValueKind != JsonValueKind.Object
                || Encoding.UTF8.GetByteCount(model.GetRawText()) > SnapshotLimit)
            {
                return false;
            }
            return IsWorkbook(model);
        }

        private static bool IsWorkbook(JsonElement model)
        {
            if (!TryReadId(model, "workbookId", out _)
                || !model.TryGetProperty("schemaVersion", out JsonElement version)
                || version.ValueKind != JsonValueKind.Number || !version.TryGetInt32(out int schema) || schema != 1
                || !model.TryGetProperty("sheets", out JsonElement sheets)
                || sheets.ValueKind != JsonValueKind.Array || sheets.GetArrayLength() == 0)
            {
                return false;
            }
            HashSet<Guid> ids = [];
            foreach (JsonElement sheet in sheets.EnumerateArray())
            {
                if (!TryReadId(sheet, "id", out Guid id) || !ids.Add(id)
                    || !sheet.TryGetProperty("name", out JsonElement name) || name.ValueKind != JsonValueKind.String)
                {
                    return false;
                }
            }
            return true;
        }

        private static bool TryReadId(JsonElement parent, string key, out Guid id)
        {
            id = Guid.Empty;
            return parent.ValueKind == JsonValueKind.Object && parent.TryGetProperty(key, out JsonElement value)
                && value.ValueKind == JsonValueKind.String && Guid.TryParseExact(value.GetString(), "N", out id)
                && id != Guid.Empty;
        }
    }
}
