import { expect, test } from "vitest";
import { hasUpdate } from "./releaseVersion";

test.each([
  ["0.1.9", "0.1.10", true],
  ["0.1.99", "0.2.0", true],
  ["0.1.10", "0.1.10", false],
  ["0.1.10", "0.1.9", false],
  ["0.1.10", "", false],
  ["0.1.10", "<html>", false],
])("checks %s against published %s", (current, available, expected) => {
  expect(hasUpdate(current, available)).toBe(expected);
});
