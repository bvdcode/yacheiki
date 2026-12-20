import type * as Engine from "@bvdcode/recalc/engine";

export type SheetEngine = Pick<
  typeof Engine,
  | "collab_begin"
  | "collab_end"
  | "collab_unacknowledged"
  | "collab_receive"
  | "collab_acknowledge"
  | "collab_flush"
  | "collab_resend"
  | "protocol_version"
  | "session_new"
  | "session_snapshot"
  | "session_load_snapshot"
  | "session_save"
>;
export type Editor = {
  readonly editSurface: { value: string } | null;
  commit(value: string, advance: boolean): boolean;
  wasmApi(): SheetEngine;
  markSaved(): void;
  setReadOnly(on: boolean): void;
  setLocale(locale: string): void;
  setScrollSpeed(scale: number): void;
  setMessages(locale: string, messages: Record<string, string>): void;
  adoptCollabDocument(event: {
    reason: "joined" | "remote";
    editable: boolean;
  }): void;
};

export function exportWorkbook(engine: SheetEngine, title: string) {
  const blob = new Blob([Uint8Array.from(engine.session_save())], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = title + ".xlsx";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function decode(value: string) {
  return Uint8Array.from(atob(value), (ch) => ch.charCodeAt(0));
}

export function encode(bytes: Uint8Array) {
  const parts: string[] = [];
  const length = 8192;
  for (let offset = 0; offset < bytes.length; offset += length) {
    parts.push(String.fromCharCode(...bytes.subarray(offset, offset + length)));
  }
  return btoa(parts.join(""));
}

export function openCalcUrl(file: string) {
  return new URL(`/opencalc/${file}`, window.location.origin).href;
}

export async function importWorkbook(file: File) {
  const url = openCalcUrl("pkg/casual_calc_wasm.js");
  const module: typeof Engine = await import(/* @vite-ignore */ url);
  await module.default();
  module.session_open(new Uint8Array(await file.arrayBuffer()));
  return encode(module.session_snapshot());
}
