import russian from "./openCalc.ru.json";

type Command =
  { id: string; label: string } | { kind: "heading"; label: string };
type Group = { label: string; items: (Command | { rows: Command[][] })[] };
type Tab = { id: string; label: string; groups: Group[] };

const labels = new Map(Object.entries(russian));

export async function localizeRibbon() {
  const url = "/opencalc/ribbon.model.js";
  const { TABS }: { TABS: Tab[] } = await import(/* @vite-ignore */ url);
  translateTabs(TABS);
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
