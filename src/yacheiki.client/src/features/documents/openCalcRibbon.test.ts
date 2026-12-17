import { expect, test } from "vitest";
import { ribbonOverflow, translateTabs } from "./openCalcRibbon";

test("an exact fit needs no overflow menu", () => {
  expect(ribbonOverflow([60, 80, 100], 0, 240, 30)).toEqual([
    false,
    false,
    false,
  ]);
});

test("overflow reserves room for the selected tab and the menu", () => {
  expect(ribbonOverflow([60, 80, 100], 2, 190, 30)).toEqual([
    false,
    true,
    false,
  ]);
  expect(ribbonOverflow([60, 80, 100], 2, 189, 30)).toEqual([
    true,
    true,
    false,
  ]);
});

test("localizes commands and headings without command IDs in the same ribbon row", () => {
  const heading = { kind: "heading" as const, label: "Gridlines" };
  const toggle = { id: "sheet.gridlines.view", label: "View" };
  const group = {
    label: "Sheet Options",
    items: [{ rows: [[heading, toggle]] }],
  };
  const tab = { id: "pagelayout", label: "Page Layout", groups: [group] };

  translateTabs([tab]);

  expect(tab.label).toBe("Разметка страницы");
  expect(group.label).toBe("Параметры листа");
  expect(heading.label).toBe("Сетка");
  expect(toggle.label).toBe("Сетка");
});
