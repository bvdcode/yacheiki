import { expect, test } from "vitest";
import { translateTabs } from "./openCalcRibbon";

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
