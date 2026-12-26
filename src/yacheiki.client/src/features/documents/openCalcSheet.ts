import recalc from "@bvdcode/recalc/package.json";
import type { UserPreferences } from "../accounts/userPreferences";
import { listenForFileActions, type FileAction } from "./openCalcFile";
import { type Editor, openCalcUrl } from "./openCalc";
import type { PresenceEditor } from "./workbookPresence";
import { dockRibbon, localizeHeader, prepareRibbon } from "./openCalcRibbon";
import russian from "./openCalc.ru.json";
import chrome from "./openCalcSheet.css?inline";

interface Sheet extends HTMLElement {
  ready: Promise<
    Editor &
      PresenceEditor & {
        sheetViews: { clear(): void };
        endEdit(refocus: boolean): void;
        setCapabilities(options: { chrome: "web"; canSaveAs: boolean }): void;
        relayout(): void;
      }
  >;
  chrome(options: { header: boolean }): void;
  commands(rules: { hidden: string[] }): Promise<this>;
  setColorScheme(scheme: "light" | "dark" | "auto"): void;
}

interface Ribbon {
  start(options: { root: ShadowRoot; host: Element; editor: Editor }): Promise<{
    setLabels(value: UserPreferences["ribbonLabels"]): void;
    _toggleDisplay(): void;
  }>;
  stop(root: ShadowRoot): void;
}

declare global {
  interface HTMLElementTagNameMap {
    "opencalc-sheet": Sheet;
  }
}

function slot(name: string) {
  const element = document.createElement("slot");
  element.name = name;
  return element;
}

async function initialize(sheet: Sheet) {
  const editor = await sheet.ready;
  const root = sheet.shadowRoot;
  const shell = root?.querySelector(".editor-body");
  const header = root?.querySelector(".app-header");
  const identity = header?.querySelector(".doc-identity");
  const actions = header?.querySelector(".header-right");
  if (!root || !shell || !header || !identity || !actions) {
    throw new Error("OpenCalc header unavailable");
  }

  const styles = new CSSStyleSheet();
  styles.replaceSync(chrome);
  root.adoptedStyleSheets.push(styles);
  header.prepend(slot("home"));
  const title = document.createElement("div");
  title.className = "workbook-title";
  title.append(slot("title"));
  identity.after(title);
  actions.prepend(slot("show-ribbon"), slot("actions"));
  actions.append(slot("account"));
  root.querySelector("#zoom-widget")?.before(slot("status"));
  editor.setCapabilities({ chrome: "web", canSaveAs: false });
  await sheet.commands({
    hidden: [
      "toolbar.settings",
      "view.settings",
      "tools.settings",
      "view.theme",
      "view.theme.auto",
      "view.theme.light",
      "view.theme.dark",
    ],
  });
  editor.setMessages("ru", russian);
  const url = openCalcUrl(`ribbon.js?v=${recalc.version}`);
  const ribbon: Ribbon = await import(/* @vite-ignore */ url);
  return { editor, root, shell, ribbon };
}

// OpenCalc shares one editor core and its document listeners across the page.
let instance:
  { sheet: Sheet; ready: ReturnType<typeof initialize> } | undefined;

export async function mountSheet(
  host: HTMLElement,
  signal: AbortSignal,
  language: string,
  onAction: (id: FileAction) => void,
  guest = false,
) {
  const url = openCalcUrl(`embed.js?v=${recalc.version}`);
  await import(/* @vite-ignore */ url);
  signal.throwIfAborted();
  const sheet = instance?.sheet ?? document.createElement("opencalc-sheet");
  const run = await prepareRibbon(language, sheet, guest);
  signal.throwIfAborted();
  listenForFileActions(sheet, signal, onAction);
  sheet.chrome({ header: true });
  host.append(sheet);
  signal.addEventListener("abort", () => sheet.remove(), { once: true });
  if (!instance) {
    const ready = initialize(sheet).catch((error: Error) => {
      instance = undefined;
      throw error;
    });
    instance = { sheet, ready };
  }
  const { editor, root, shell, ribbon } = await instance.ready;
  signal.throwIfAborted();
  const controls = await ribbon.start({ root, host: shell, editor });
  signal.throwIfAborted();
  if (language === "ru") {
    localizeHeader(root);
  }
  const undock = dockRibbon(root, slot("more-tabs"));
  editor.relayout();
  const observer = new ResizeObserver(() => editor.relayout());
  observer.observe(host);
  signal.addEventListener(
    "abort",
    () => {
      observer.disconnect();
      undock();
      ribbon.stop(root);
      editor.endEdit(false);
      editor.sheetViews.clear();
      const engine = editor.wasmApi();
      engine.collab_end();
      engine.session_new();
    },
    { once: true },
  );
  return { sheet, editor, controls, run };
}
