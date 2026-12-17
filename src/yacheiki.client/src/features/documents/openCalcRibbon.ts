import { openCalcUrl } from "./openCalc";
import {
  fileTab,
  registerFileActions,
  type RegisterFileAction,
} from "./openCalcFile";
import { historyGroup, type HistoryCommand } from "./workbookHistory";
import russian from "./openCalc.ru.json";

type Command =
  { id: string; label: string } | { kind: "heading"; label: string };
type Group = { label: string; items: (Command | { rows: Command[][] })[] };
type Tab = { id: string; label: string; groups: Group[] };

const labels = new Map(Object.entries(russian));
let englishTabs: Tab[] | undefined;

type Commands = {
  register: RegisterFileAction;
  run(id: HistoryCommand): boolean;
};

export async function prepareRibbon(language: string, sheet: HTMLElement) {
  const url = openCalcUrl("ribbon.model.js");
  const commands = openCalcUrl("commands.js");
  const [{ TABS }, { register, run }]: [{ TABS: Tab[] }, Commands] =
    await Promise.all([
      import(/* @vite-ignore */ url),
      import(/* @vite-ignore */ commands),
    ]);
  englishTabs ??= TABS.slice();
  const file = structuredClone(fileTab);
  const tabs = structuredClone(englishTabs);
  const home = tabs.find((tab) => tab.id === "home");
  if (!home) {
    throw new Error("OpenCalc Home tab unavailable");
  }
  home.groups.unshift(structuredClone(historyGroup));
  TABS.splice(0, TABS.length, file, ...tabs);
  if (language === "ru") {
    translateTabs(TABS);
  }
  registerFileActions(file, sheet, register);
  return run;
}

export function translateTabs(tabs: Tab[]) {
  for (const tab of tabs) {
    tab.label = labels.get("command." + tab.id) ?? tab.label;
    for (const group of tab.groups) {
      group.label = labels.get("group." + group.label) ?? group.label;
      for (const item of group.items) {
        const buttons = "rows" in item ? item.rows.flat() : [item];
        for (const button of buttons) {
          if (!("id" in button)) {
            button.label =
              labels.get("heading." + button.label) ?? button.label;
            continue;
          }
          const key = button.id.startsWith("toolbar.") ? "tip." : "command.";
          button.label = labels.get(key + button.id) ?? button.label;
        }
      }
    }
  }
}

export function localizeHeader(root: ShadowRoot) {
  const search = root.querySelector<HTMLInputElement>(".rb-search-input");
  if (search) {
    search.placeholder = russian["ribbon.search"];
    search.setAttribute("aria-label", search.placeholder);
  }
}

export function ribbonOverflow(
  widths: number[],
  selected: number,
  available: number,
  menuWidth: number,
) {
  if (widths.reduce((sum, width) => sum + width, 0) <= available) {
    return widths.map(() => false);
  }
  let remaining = available - menuWidth - widths[selected];
  return widths.map((width, index) => {
    if (index === selected) {
      return false;
    }
    remaining -= width;
    return remaining < 0;
  });
}

export function dockRibbon(root: ShadowRoot, more: HTMLSlotElement) {
  const header = root.querySelector(".app-header");
  const search = header?.querySelector(".rb-search");
  const ribbon = root.querySelector(".oc-ribbon");
  const strip = ribbon?.querySelector(".rb-tabs");
  const list = strip?.querySelector(".rb-tablist");
  if (!header || !search || !ribbon || !strip || !list) {
    throw new Error("OpenCalc ribbon unavailable");
  }

  // Keep the tabs inside the ribbon for keyboard navigation and collapsed mode.
  ribbon.prepend(header);
  search.before(strip);
  strip.append(more);
  const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>(".rb-tab"));
  const fit = () => {
    if (!strip.clientWidth) {
      return;
    }
    const selected = tabs.findIndex((tab) => tab.classList.contains("is-on"));
    if (selected < 0) {
      return;
    }
    const overflow = ribbonOverflow(
      tabs.map((tab) => tab.getBoundingClientRect().width),
      selected,
      strip.getBoundingClientRect().width,
      more.getBoundingClientRect().width,
    );
    const focusTab = list.contains(root.activeElement);
    tabs.forEach((tab, index) => {
      tab.setAttribute("aria-hidden", String(overflow[index]));
    });
    if (focusTab) {
      tabs[selected].focus();
    }
  };
  const resize = new ResizeObserver(fit);
  for (const item of [strip, more, ...tabs]) {
    resize.observe(item);
  }
  const selection = new MutationObserver(fit);
  selection.observe(list, {
    subtree: true,
    attributeFilter: ["aria-selected"],
  });
  fit();
  return () => {
    resize.disconnect();
    selection.disconnect();
    ribbon.before(header);
    strip.remove();
  };
}
