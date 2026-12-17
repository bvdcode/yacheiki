import type { Editor } from "./openCalc";
import { localizeHeader, localizeRibbon } from "./openCalcRibbon";
import russian from "./openCalc.ru.json";
import chrome from "./openCalcSheet.css?inline";

interface Sheet extends HTMLElement {
  ready: Promise<
    Editor & {
      setCapabilities(options: { chrome: "web"; canSaveAs: boolean }): void;
      relayout(): void;
    }
  >;
  chrome(options: { header?: boolean; toolbar?: boolean }): void;
  setColorScheme(scheme: "light" | "dark" | "auto"): void;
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

export async function mountSheet(
  host: HTMLElement,
  signal: AbortSignal,
  language: string,
) {
  const url = "/opencalc/embed.js";
  await import(/* @vite-ignore */ url);
  if (language === "ru") {
    await localizeRibbon();
  }
  signal.throwIfAborted();
  const sheet = document.createElement("opencalc-sheet");
  sheet.chrome({ header: true });
  host.append(sheet);
  signal.addEventListener("abort", () => sheet.remove(), { once: true });
  const editor = await sheet.ready;
  signal.throwIfAborted();
  const root = sheet.shadowRoot;
  const header = root?.querySelector(".app-header");
  const identity = header?.querySelector(".doc-identity");
  const actions = header?.querySelector(".header-right");
  if (!root || !header || !identity || !actions) {
    throw new Error("OpenCalc header unavailable");
  }

  const styles = new CSSStyleSheet();
  styles.replaceSync(chrome);
  root.adoptedStyleSheets.push(styles);
  header.prepend(slot("home"));
  header.querySelector(".rb-qat")?.prepend(slot("download"));
  identity.after(slot("title"));
  actions.prepend(slot("actions"));
  actions.append(slot("account"));
  root.querySelector("#zoom-widget")?.before(slot("status"));
  editor.setCapabilities({ chrome: "web", canSaveAs: false });
  editor.setMessages("ru", russian);
  if (language === "ru") {
    localizeHeader(root);
  }
  const observer = new ResizeObserver(() => editor.relayout());
  observer.observe(host);
  signal.addEventListener("abort", () => observer.disconnect(), { once: true });
  return { sheet, editor };
}
