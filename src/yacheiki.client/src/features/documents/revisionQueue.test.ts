// @vitest-environment node
import { createPeer, engine } from "./testEngine";
import { beforeEach, expect, test } from "vitest";
import { RevisionQueue } from "./revisionQueue";
import { decode, encode } from "./openCalc";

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

test("rejoining after a lost response does not insert the author's row twice", () => {
  engine.session_set_cell(0, 0, 0, "before");
  const queue = new RevisionQueue(engine, 0);
  engine.session_insert_rows(0, 0, 1);
  const packet = queue.next();
  if (!packet) {
    throw new Error("Missing insertion");
  }
  engine.session_set_cell(0, 0, 0, "later");
  queue.receive({
    ...packet,
    revision: 1,
    operations: JSON.stringify(packet.operations),
  });
  expect(engine.session_cell_input(0, 0, 0)).toBe("later");
  expect(engine.session_cell_input(0, 1, 0)).toBe("before");
  expect(queue.next()).toMatchObject({ sequence: 2, baseRevision: 1 });
});

test("two clients converge when a row insertion races a pending formula", async () => {
  const peer = await createPeer();
  peer.session_new();
  const first = new RevisionQueue(engine, 0);
  const second = new RevisionQueue(peer, 0);
  engine.session_insert_rows(0, 0, 1);
  peer.session_set_cell(0, 0, 0, "7");
  peer.session_set_cell(0, 0, 1, "=A1*3");
  const insert = first.next();
  const pending = second.next();
  if (!insert || !pending) {
    throw new Error("Both clients must have a pending edit");
  }
  first.acknowledge(1);
  second.receive({
    ...insert,
    revision: 1,
    operations: JSON.stringify(insert.operations),
  });
  const rebased = second.next();
  if (!rebased) {
    throw new Error("Pending changes lost");
  }
  expect(rebased.baseRevision).toBe(1);
  second.acknowledge(2);
  first.receive({
    ...rebased,
    revision: 2,
    operations: JSON.stringify(rebased.operations),
  });
  for (const replica of [engine, peer]) {
    expect(replica.session_cell_input(0, 1, 0)).toBe("7");
    expect(replica.session_cell_input(0, 1, 1)).toBe("=A2*3");
    expect(replica.collab_unacknowledged()).toBe(false);
    expect(replica.collab_revision()).toBe(2);
  }
});

function deliver(from: RevisionQueue, to: RevisionQueue) {
  const packet = from.next();
  if (!packet) {
    throw new Error("Missing edit");
  }
  const revision = packet.baseRevision + 1;
  from.acknowledge(revision);
  const batch = {
    ...packet,
    revision,
    operations: JSON.stringify(packet.operations),
  };
  to.receive(batch);
  return batch;
}

test("undo and redo follow the moved cell without erasing a peer edit", async () => {
  const peer = await createPeer();
  peer.collab_end();
  peer.session_new();
  const first = new RevisionQueue(engine, 0);
  const second = new RevisionQueue(peer, 0);
  engine.session_set_cell(0, 4, 0, "11");
  deliver(first, second);
  peer.session_insert_rows(0, 0, 1);
  peer.session_set_cell(0, 4, 0, "99");
  deliver(second, first);
  engine.session_undo();
  deliver(first, second);
  for (const replica of [engine, peer]) {
    expect(replica.session_cell_input(0, 4, 0)).toBe("99");
    expect(replica.session_cell_input(0, 5, 0)).toBe("");
  }
  engine.session_redo();
  deliver(first, second);
  for (const replica of [engine, peer]) {
    expect(replica.session_cell_input(0, 4, 0)).toBe("99");
    expect(replica.session_cell_input(0, 5, 0)).toBe("11");
  }
});

test("simultaneous tabs survive replay and keep their own references", async () => {
  const peer = await createPeer();
  peer.collab_end();
  peer.session_new();
  const first = new RevisionQueue(engine, 0);
  const second = new RevisionQueue(peer, 0);
  engine.session_add_sheet();
  engine.session_set_cell(1, 0, 0, "11");
  peer.session_add_sheet();
  peer.session_set_cell(1, 0, 0, "22");
  peer.session_set_cell(0, 0, 0, "=Sheet2!A1");
  expect(second.next()).toBeDefined();
  const inserted = deliver(first, second);
  const rebased = deliver(second, first);
  expect(second.needsReplay).toBe(true);
  const names = engine.session_sheet_names();
  expect(new Set<string>(JSON.parse(names)).size).toBe(3);
  expect(peer.session_sheet_names()).toBe(names);
  peer.collab_end();
  peer.session_new();
  const replay = new RevisionQueue(peer, 0);
  replay.receive(inserted);
  replay.receive(rebased);
  for (const replica of [engine, peer]) {
    replica.collab_end();
    replica.session_load_snapshot(replica.session_snapshot());
    expect(replica.session_sheet_names()).toBe(names);
    expect(replica.session_cell_input(1, 0, 0)).toBe("11");
    expect(replica.session_cell_input(2, 0, 0)).toBe("22");
    expect(replica.session_evaluate(0, "A1")).toBe("22");
  }
});
