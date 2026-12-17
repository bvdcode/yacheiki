import { openCalcUrl } from "./openCalc";
import russian from "./openCalc.ru.json";

type Command =
  { id: string; label: string } | { kind: "heading"; label: string };
type Group = { label: string; items: (Command | { rows: Command[][] })[] };
type Tab = { id: string; label: string; groups: Group[] };

const labels = new Map(Object.entries(russian));
let englishTabs: Tab[] | undefined;

export async function localizeRibbon(language: string) {
  const url = openCalcUrl("ribbon.model.js");
  const { TABS }: { TABS: Tab[] } = await import(/* @vite-ignore */ url);
  if (language === "ru") {
    if (englishTabs) {
      return;
    }
    englishTabs = structuredClone(TABS);
    translateTabs(TABS);
  } else if (englishTabs) {
    TABS.splice(0, TABS.length, ...englishTabs);
    englishTabs = undefined;
  }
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
  const file = root.querySelector(".rb-file");
  const search = root.querySelector<HTMLInputElement>(".rb-search-input");
  if (file) {
    file.textContent = russian["command.file"];
  }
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
  const file = strip?.querySelector(".rb-file");
  const list = strip?.querySelector(".rb-tablist");
  if (!header || !search || !ribbon || !strip || !file || !list) {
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
      strip.getBoundingClientRect().width - file.getBoundingClientRect().width,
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
  for (const item of [strip, file, more, ...tabs]) {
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
