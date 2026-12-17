// @vitest-environment node
import { readFileSync } from "node:fs";
import * as engine from "@opencalc/engine";
import { beforeAll, beforeEach, expect, test } from "vitest";
import { RevisionQueue } from "./revisionQueue";
import { decode, encode } from "./openCalc";

beforeAll(() => {
  const bytes = readFileSync(
    "node_modules/@opencalc/engine/casual_calc_wasm_bg.wasm",
  );
  engine.initSync({ module: Uint8Array.from(bytes) });
});
beforeEach(() => {
  engine.collab_end();
  engine.session_new();
});

function remote(change: () => void) {
  const sender = new RevisionQueue(engine, 0);
  change();
  const packet = sender.next();
  if (!packet) {
    throw new Error("Empty test edit");
  }
  engine.collab_end();
  engine.session_new();
  return {
    revision: 1,
    clientId: packet.clientId,
    sequence: packet.sequence,
    operations: JSON.stringify(packet.operations),
  };
}

test("retry preserves the original packet until acknowledged", () => {
  const queue = new RevisionQueue(engine, 0);
  engine.session_set_cell(0, 1, 0, "=2+2");
  const first = queue.next();
  engine.session_set_cell(0, 1, 1, "second");
  expect(queue.next()).toEqual(first);
  expect(() => queue.acknowledge(2)).toThrow();
  queue.acknowledge(1);
  expect(queue.next()).toMatchObject({ baseRevision: 1, sequence: 2 });
  queue.acknowledge(2);
  expect(queue.next()).toBeUndefined();
  expect(engine.collab_unacknowledged()).toBe(false);
});

test("a packet with several operations advances the revision once", () => {
  const changes = remote(() => {
    engine.session_set_cell(0, 0, 0, "12");
    engine.session_set_cell(0, 0, 1, "=A1+1");
  });
  const queue = new RevisionQueue(engine, 0);
  queue.receive(changes);
  expect(engine.session_cell_input(0, 0, 0)).toBe("12");
  expect(engine.session_cell_input(0, 0, 1)).toBe("=A1+1");
  expect(engine.collab_revision()).toBe(1);
  expect(queue.next()).toBeUndefined();
});

test("an insertion shifts both a pending cell and its formula", () => {
  const insert = remote(() => engine.session_insert_rows(0, 4, 1));
  const queue = new RevisionQueue(engine, 0);
  engine.session_set_cell(0, 4, 1, "=A5*2");
  const initial = queue.next();
  queue.receive(insert);
  const next = queue.next();
  expect(next?.baseRevision).toBe(1);
  expect(next?.sequence).toBe(initial?.sequence);
  expect(engine.session_cell_input(0, 5, 1)).toBe("=A6*2");
  queue.acknowledge(2);
  expect(queue.needsReplay).toBe(false);
});

test("overlapping structural edits require replay only after acknowledgement", () => {
  const insert = remote(() => engine.session_insert_rows(0, 7, 1));
  engine.session_set_cell(0, 0, 1, "=SUM(A1:A8)");
  const queue = new RevisionQueue(engine, 0);
  engine.session_delete_rows(0, 7, 1);
  queue.receive(insert);
  expect(queue.needsReplay).toBe(false);
  expect(queue.next()).toBeDefined();
  queue.acknowledge(2);
  expect(queue.needsReplay).toBe(true);
});

test("a missing revision is rejected before changes are applied", () => {
  const batch = remote(() => engine.session_set_cell(0, 0, 2, "12"));
  const queue = new RevisionQueue(engine, 0);
  expect(() => queue.receive({ ...batch, revision: 2 })).toThrow();
  expect(engine.session_cell_input(0, 0, 2)).toBe("");
  queue.receive(batch);
  expect(engine.session_cell_input(0, 0, 2)).toBe("12");
});

test("an imported workbook can reopen from the snapshot and accept more edits", () => {
  engine.session_set_cell(0, 0, 1, "Ячейки");
  const file = engine.session_save();
  engine.session_open(file);
  const snapshot = encode(engine.session_snapshot());
  engine.session_new();
  engine.session_load_snapshot(decode(snapshot));
  expect(engine.session_cell_input(0, 0, 1)).toBe("Ячейки");
  const queue = new RevisionQueue(engine, 50);
  engine.session_set_cell(0, 2, 1, "=A3*2");
  expect(queue.next()?.baseRevision).toBe(50);
});
