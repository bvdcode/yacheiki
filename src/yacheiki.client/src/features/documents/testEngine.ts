import { readFileSync } from "node:fs";
import * as engine from "@bvdcode/recalc/engine";

const wasm = readFileSync(
  new URL(import.meta.resolve("@bvdcode/recalc/engine.wasm")),
);
engine.initSync({ module: wasm });
export { engine };

export async function createPeer() {
  const peer: typeof engine = await import(
    import.meta.resolve("@bvdcode/recalc/engine") + "?peer"
  );
  peer.initSync({ module: wasm });
  return peer;
}
