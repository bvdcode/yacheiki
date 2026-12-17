const undo = "toolbar.undo";
const redo = "toolbar.redo";
export type HistoryCommand = typeof undo | typeof redo;

export const historyGroup = {
  label: "History",
  icon: "history",
  items: [
    {
      kind: "large",
      id: undo,
      icon: "arrow_undo",
      label: "Undo (Ctrl+Z)",
      tip: "ZU",
    },
    {
      kind: "large",
      id: redo,
      icon: "arrow_redo",
      label: "Redo (Ctrl+Y, Ctrl+Shift+Z)",
      tip: "ZR",
    },
  ],
};

export function historyShortcut(
  event: KeyboardEvent,
): HistoryCommand | undefined {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.altKey ||
    event.ctrlKey === event.metaKey
  ) {
    return;
  }

  const target = event.composedPath()[0];
  if (!(target instanceof HTMLElement)) {
    return;
  }
  // OpenCalc parks its idle keyboard input on the grid for IME composition.
  if (
    !target.matches(".oc-ime-host") &&
    (target.isContentEditable ||
      target.closest(
        'input, textarea, select, [role="textbox"], [role="dialog"]',
      ))
  ) {
    return;
  }

  const key = /^[a-z]$/i.test(event.key)
    ? "Key" + event.key.toUpperCase()
    : event.code;
  if (key === "KeyZ") {
    return event.shiftKey ? redo : undo;
  }
  if (key === "KeyY" && !event.shiftKey) {
    return redo;
  }
}
