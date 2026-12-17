import { expect, test } from "vitest";
import { translateTabs } from "./openCalcRibbon";
import {
  historyGroup,
  historyShortcut,
  type HistoryCommand,
} from "./workbookHistory";

function shortcut(
  init: KeyboardEventInit,
  element: HTMLElement = document.createElement("canvas"),
) {
  let command: HistoryCommand | undefined;
  element.addEventListener(
    "keydown",
    (event) => {
      command = historyShortcut(event);
    },
    { once: true },
  );
  element.dispatchEvent(new KeyboardEvent("keydown", init));
  return command;
}

test("Home history buttons use the same commands as the shortcuts", () => {
  const group = structuredClone(historyGroup);
  translateTabs([{ id: "home", label: "Home", groups: [group] }]);
  expect(group.label).toBe("История");
  expect(group.items.map((item) => item.label)).toEqual([
    "Отменить (Ctrl+Z)",
    "Повторить (Ctrl+Y, Ctrl+Shift+Z)",
  ]);
  expect(group.items.map((item) => item.id)).toEqual([
    shortcut({ key: "z", ctrlKey: true }),
    shortcut({ key: "y", ctrlKey: true }),
  ]);
});

test("history shortcuts support Ctrl, Command, Cyrillic and swapped Y/Z keys", () => {
  const control = { ctrlKey: true };
  const command = { metaKey: true };
  for (const modifier of [control, command]) {
    expect(shortcut({ ...modifier, key: "я", code: "KeyZ" })).toBe(
      "toolbar.undo",
    );
    expect(shortcut({ ...modifier, key: "н", code: "KeyY" })).toBe(
      "toolbar.redo",
    );
    expect(
      shortcut({ ...modifier, key: "Я", code: "KeyZ", shiftKey: true }),
    ).toBe("toolbar.redo");
    expect(shortcut({ ...modifier, key: "z", code: "KeyY" })).toBe(
      "toolbar.undo",
    );
    expect(shortcut({ ...modifier, key: "y", code: "KeyZ" })).toBe(
      "toolbar.redo",
    );
  }
});

test("text inputs own undo except when the idle grid holds the IME input", () => {
  const undo = { ctrlKey: true, key: "z" };
  const editor = document.createElement("textarea");
  expect(shortcut(undo, editor)).toBeUndefined();
  expect(shortcut(undo, document.createElement("input"))).toBeUndefined();
  editor.classList.add("oc-ime-host");
  expect(shortcut(undo, editor)).toBe("toolbar.undo");
  expect(shortcut({ ...undo, isComposing: true }, editor)).toBeUndefined();
  expect(shortcut({ ...undo, altKey: true }, editor)).toBeUndefined();
  expect(shortcut({ key: "z" }, editor)).toBeUndefined();
});
