import { openCalcUrl } from "./openCalc";

const actions = ["workbook.new", "workbook.open", "workbook.download"] as const;
export type FileAction = (typeof actions)[number];

function button(id: string, icon: string, label: string, tip: string) {
  return { kind: "large", id, icon, label, tip };
}

export const fileTab = {
  id: "file",
  label: "File",
  key: "F",
  groups: [
    {
      label: "Workbook",
      icon: "folder_open",
      items: [
        button("workbook.new", "document_add", "New", "N"),
        button("workbook.open", "folder_open", "Open file", "O"),
      ],
    },
    {
      label: "Info",
      icon: "info",
      fold: 1,
      items: [
        button("file.properties", "info", "Properties", "I"),
        button("file.version-history", "history", "Version History", "H"),
      ],
    },
    {
      label: "Download",
      icon: "arrow_download",
      items: [
        button("workbook.download", "arrow_download", "Download XLSX", "D"),
        button("file.export-as-pdf", "document_pdf", "Export PDF", "E"),
      ],
    },
    {
      label: "Print",
      icon: "print",
      items: [
        button("file.print", "print", "Print", "P"),
        button("file.page-setup", "document_one_page", "Page Setup", "S"),
      ],
    },
  ],
};

type Commands = {
  register(id: FileAction, command: { label: string; run(): void }): void;
};

export async function registerFileActions(
  tab: typeof fileTab,
  sheet: HTMLElement,
) {
  const url = openCalcUrl("commands.js");
  const { register }: Commands = await import(/* @vite-ignore */ url);
  const buttons = tab.groups.flatMap((group) => group.items);
  for (const id of actions) {
    const item = buttons.find((button) => button.id === id);
    if (!item) {
      throw new Error("Missing File command: " + id);
    }
    register(id, {
      label: item.label,
      run: () => sheet.dispatchEvent(new Event(id)),
    });
  }
}

export function listenForFileActions(
  sheet: HTMLElement,
  signal: AbortSignal,
  onAction: (id: FileAction) => void,
) {
  for (const id of actions) {
    sheet.addEventListener(id, () => onAction(id), { signal });
  }
}
