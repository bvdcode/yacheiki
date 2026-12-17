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
