import { expect, test } from "vitest";
import { fileTab, listenForFileActions, type FileAction } from "./openCalcFile";
import {
  ribbonLayout,
  ribbonOverflow,
  showRibbonTitle,
  translateTabs,
} from "./openCalcRibbon";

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

test("the title shifts before search collapses and moves before the tabs last", () => {
  const layout = (width: number) => ribbonLayout(width, 810, 180, 100);
  expect(layout(1800)).toBe("centered");
  expect(layout(1600)).toBe("shifted");
  expect(layout(1400)).toBe("compact");
  expect(layout(1300)).toBe("title-first");
});

test("the same window accommodates different tab labels, titles and participants", () => {
  expect(ribbonLayout(1440, 640, 160, 100)).toBe("centered");
  expect(ribbonLayout(1440, 640, 256, 100)).toBe("shifted");
  expect(ribbonLayout(1440, 800, 256, 100)).toBe("compact");
  expect(ribbonLayout(1440, 740, 240, 260)).toBe("compact");
});

test("the title disappears before any tab goes into the menu", () => {
  const widths = [60, 80, 100];
  expect(showRibbonTitle(120, 120, false)).toBe(true);
  expect(showRibbonTitle(119, 120, false)).toBe(false);
  expect(ribbonOverflow(widths, 0, 240, 30)).toEqual([false, false, false]);
  expect(ribbonOverflow(widths, 0, 239, 30)).toEqual([false, false, true]);
});

test("a resize keeps an active rename in view", () => {
  expect(showRibbonTitle(-50, 120, true)).toBe(true);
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
