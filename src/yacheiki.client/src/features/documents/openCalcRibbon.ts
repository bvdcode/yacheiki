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

export async function prepareRibbon(
  language: string,
  sheet: HTMLElement,
  guest = false,
) {
  const url = openCalcUrl("ribbon.model.js");
  const commands = openCalcUrl("commands.js");
  const [{ TABS }, { register, run }]: [{ TABS: Tab[] }, Commands] =
    await Promise.all([
      import(/* @vite-ignore */ url),
      import(/* @vite-ignore */ commands),
    ]);
  englishTabs ??= TABS.slice();
  const file = structuredClone(fileTab);
  if (guest) {
    file.groups = file.groups.filter((group) => group.label !== "Workbook");
  }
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
  registerFileActions(fileTab, sheet, register);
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

export function ribbonLayout(
  width: number,
  leading: number,
  title: number,
  trailing: number,
) {
  const offset = leading + title / 2 - width / 2;
  const searchRoom = width - leading - title - trailing;
  const swapAt = width / 6;
  const collapseAt = width / 8;
  if (offset > swapAt) {
    return "title-first";
  }
  if (offset > collapseAt || searchRoom < width / 5) {
    return "compact";
  }
  if (offset > 0) {
    return "shifted";
  }
  return "centered";
}

export function showRibbonTitle(
  room: number,
  title: number,
  renaming: boolean,
) {
  return renaming || title <= room;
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
  const header = root.querySelector<HTMLElement>(".app-header");
  const home = header?.querySelector('slot[name="home"]');
  const title = header?.querySelector(".workbook-title");
  const titleSlot = title?.querySelector("slot");
  const actions = header?.querySelector(".header-right");
  const search = header?.querySelector(".rb-search");
  const ribbon = root.querySelector(".oc-ribbon");
  const strip = ribbon?.querySelector(".rb-tabs");
  const list = strip?.querySelector(".rb-tablist");
  if (
    !header ||
    !home ||
    !title ||
    !titleSlot ||
    !actions ||
    !search ||
    !ribbon ||
    !strip ||
    !list
  ) {
    throw new Error("OpenCalc ribbon unavailable");
  }

  // Keep the tabs inside the ribbon for keyboard navigation and collapsed mode.
  ribbon.prepend(header);
  search.before(strip);
  strip.append(more);
  const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>(".rb-tab"));
  const width = (element: Element) => element.getBoundingClientRect().width;
  const fit = () => {
    if (!header.clientWidth || !strip.getClientRects().length) {
      return;
    }
    const selected = tabs.findIndex((tab) => tab.classList.contains("is-on"));
    if (selected < 0) {
      return;
    }
    const widths = tabs.map(width);
    const style = getComputedStyle(header);
    const gap = parseFloat(style.columnGap);
    const available = width(header) - 2 * parseFloat(style.paddingInlineStart);
    const start = width(home) + gap;
    const end = width(actions) + 2 * gap;
    const tabsWidth = widths.reduce((sum, value) => sum + value, 0);
    const leading = start + tabsWidth + gap;
    const name = width(titleSlot);
    const layout = ribbonLayout(available, leading, name, end);
    if (header.dataset.layout !== layout) {
      header.dataset.layout = layout;
    }
    const room = available - start - end - gap - width(search);
    header.toggleAttribute(
      "data-hide-title",
      !showRibbonTitle(room - tabsWidth, name, title.matches(":focus-within")),
    );
    const hidden = ribbonOverflow(
      widths,
      selected,
      room - width(title),
      width(more),
    );
    const focusTab = list.contains(root.activeElement);
    tabs.forEach((tab, index) => {
      tab.setAttribute("aria-hidden", String(hidden[index]));
    });
    if (focusTab) {
      tabs[selected].focus();
    }
  };
  let frame = 0;
  const resize = new ResizeObserver((entries) => {
    cancelAnimationFrame(frame);
    if (entries.some((entry) => entry.target === header)) {
      fit();
      return;
    }
    frame = requestAnimationFrame(fit);
  });
  for (const item of [
    header,
    home,
    titleSlot,
    actions,
    search,
    more,
    ...tabs,
  ]) {
    resize.observe(item);
  }
  const selection = new MutationObserver(fit);
  selection.observe(list, {
    subtree: true,
    attributeFilter: ["aria-selected"],
  });
  header.addEventListener("slotchange", fit);
  title.addEventListener("focusout", fit);
  fit();
  return () => {
    resize.disconnect();
    cancelAnimationFrame(frame);
    selection.disconnect();
    header.removeEventListener("slotchange", fit);
    title.removeEventListener("focusout", fit);
    delete header.dataset.layout;
    header.removeAttribute("data-hide-title");
    ribbon.before(header);
    strip.remove();
  };
}
