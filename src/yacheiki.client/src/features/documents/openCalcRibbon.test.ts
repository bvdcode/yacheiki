import { expect, test } from "vitest";
import { fileTab, listenForFileActions, type FileAction } from "./openCalcFile";
import { ribbonOverflow, translateTabs } from "./openCalcRibbon";

test("File groups use the active language and open documents through the application", () => {
  const tab = structuredClone(fileTab);
  translateTabs([tab]);
  expect(tab.label).toBe("Файл");
  expect(tab.groups.map((group) => group.label)).toEqual([
    "Книга",
    "Сведения",
    "Скачать",
    "Печать",
  ]);
  expect(
    tab.groups.flatMap((group) => group.items.map((item) => item.id)),
  ).toEqual([
    "workbook.new",
    "workbook.open",
    "file.properties",
    "file.version-history",
    "workbook.download",
    "file.export-as-pdf",
    "file.print",
    "file.page-setup",
  ]);
  expect(fileTab.label).toBe("File");
});

test("reopening the shared editor detaches the previous document's file actions", () => {
  const sheet = document.createElement("div");
  const first = new AbortController();
  const next = new AbortController();
  const calls: FileAction[] = [];
  listenForFileActions(sheet, first.signal, (id) => calls.push(id));
  sheet.dispatchEvent(new Event("workbook.open"));
  first.abort();
  listenForFileActions(sheet, next.signal, (id) => calls.push(id));
  sheet.dispatchEvent(new Event("workbook.download"));
  next.abort();
  sheet.dispatchEvent(new Event("workbook.new"));
  expect(calls).toEqual(["workbook.open", "workbook.download"]);
});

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
