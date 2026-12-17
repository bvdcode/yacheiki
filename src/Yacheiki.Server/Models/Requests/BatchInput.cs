// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.ComponentModel.DataAnnotations;
using System.Text.Json;

namespace Yacheiki.Server.Models.Requests
{
    public record BatchInput(Guid ClientId, long Sequence, long BaseRevision, JsonElement Operations) : IValidatableObject
    {
        public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
        {
            if (ClientId == Guid.Empty || Sequence <= 0 || BaseRevision < 0 ||
                Operations.ValueKind != JsonValueKind.Array || Operations.GetArrayLength() == 0 ||
                Operations.EnumerateArray().Any(op => !IsWireOperation(op)))
            {
                yield return new ValidationResult("Invalid operation batch.");
            }
        }

        private static bool IsWireOperation(JsonElement operation)
        {
            return operation.ValueKind == JsonValueKind.Object
                && operation.TryGetProperty("op", out JsonElement body) && body.ValueKind == JsonValueKind.Object
                && body.GetPropertyCount() == 1
                && body.EnumerateObject().First().Value.ValueKind is JsonValueKind.Object or JsonValueKind.Array
                && operation.TryGetProperty("formulas", out JsonElement formulas) && formulas.ValueKind == JsonValueKind.Object
                && operation.TryGetProperty("styles", out JsonElement styles) && styles.ValueKind == JsonValueKind.Object;
        }
    }
}
