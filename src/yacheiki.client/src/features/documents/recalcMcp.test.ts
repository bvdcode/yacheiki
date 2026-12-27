// @vitest-environment node
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { dirname } from "node:path";
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { engine } from "./testEngine";
import { parseSnapshot, snapshotBytes } from "./openCalc";
import type { WorkbookSnapshot } from "./documentsApi";
import { RevisionQueue } from "./revisionQueue";

const worker = fileURLToPath(
  new URL("../../../../Yacheiki.Server/Mcp/recalc.mjs", import.meta.url),
);
const pkg = dirname(
  fileURLToPath(import.meta.resolve("@bvdcode/recalc/engine")),
);
const sheet = "Sheet1";

async function run(
  action: object,
  editing: boolean,
  batches: object[] = [],
  snapshot?: WorkbookSnapshot,
) {
  const child = spawn(process.execPath, [worker, pkg]);
  const closed = once(child, "close");
  const output = text(child.stdout);
  const errors = text(child.stderr);
  const header = {
    clientId: randomUUID(),
    action,
    editing,
    snapshotRevision: 0,
    snapshot,
  };
  child.stdin.end(
    [header, ...batches].map((entry) => JSON.stringify(entry)).join("\n") +
      "\n",
  );
  const [code] = await closed;
  expect(code, await errors).toBe(0);
  const reply: {
    operations?: object[];
    result?: WorkbookSnapshot | string;
    error?: string;
  } = JSON.parse(await output);
  return reply;
}

test("MCP replays a snapshot and editor edits and returns a batch the editor can apply", async () => {
  engine.collab_end();
  engine.session_new();
  engine.session_set_cell(0, 0, 0, "3");
  const snapshot = parseSnapshot(engine.session_snapshot());
  const queue = new RevisionQueue(engine, 0);
  engine.session_set_cell(0, 0, 1, "7");
  const first = {
    revision: 1,
    operations: JSON.stringify(queue.next()?.operations),
  };
  queue.acknowledge(1);
  const edit = await run(
    {
      kind: "write_cells",
      sheet,
      cells: [
        { address: "AA2", input: "=A1+B1" },
        { address: "AB2", input: "'007" },
      ],
    },
    true,
    [first],
    snapshot,
  );
  expect(edit.error).toBeUndefined();
  const second = {
    revision: 2,
    clientId: randomUUID(),
    sequence: 1,
    operations: JSON.stringify(edit.operations),
  };
  queue.receive(second);
  expect(engine.session_evaluate(0, "AA2")).toBe("10");
  const read = await run(
    { kind: "read_range", sheet, range: "AA2:AC2" },
    false,
    [first, second],
    snapshot,
  );
  expect(read.result).toMatchObject({
    cells: [
      { address: "AA2", input: "=A1+B1", value: "10" },
      { address: "AB2", value: "007" },
    ],
  });
  expect(read.operations).toEqual([]);
  const checkpoint = await run(
    { kind: "snapshot" },
    false,
    [first, second],
    snapshot,
  );
  expect(checkpoint.error).toBeUndefined();
  if (
    typeof checkpoint.result !== "object" ||
    checkpoint.result === null ||
    Array.isArray(checkpoint.result)
  ) {
    throw new Error("Workbook snapshot missing");
  }
  engine.collab_end();
  engine.session_load_snapshot(snapshotBytes(checkpoint.result));
  expect(engine.session_cell_input(0, 0, 0)).toBe("3");
  expect(engine.session_cell_input(0, 0, 1)).toBe("7");
  expect(engine.session_evaluate(0, "AA2")).toBe("10");
});

test("an invalid edit never returns a partial batch", async () => {
  const reply = await run(
    {
      kind: "write_cells",
      sheet,
      cells: [
        { address: "A1", input: "3" },
        { address: "XFE1", input: "5" },
      ],
    },
    true,
  );
  expect(reply.error).toMatch(/outside/);
  expect(reply.operations).toBeUndefined();
  const large = await run(
    { kind: "clear_range", sheet, range: "A1:A1001" },
    true,
  );
  expect(large.error).toMatch(/1000/);
});

test("sheet changes persist through the journal", async () => {
  const added = await run({ kind: "add_sheet", name: "Sales" }, true);
  const first = { revision: 1, operations: JSON.stringify(added.operations) };
  const duplicate = await run(
    { kind: "duplicate_sheet", sheet: "Sales" },
    true,
    [first],
  );
  const second = {
    revision: 2,
    operations: JSON.stringify(duplicate.operations),
  };
  const list = await run({ kind: "list_sheets" }, false, [first, second]);
  expect(list.result).toMatchObject([
    { name: sheet },
    { name: "Sales" },
    { name: "Sales (2)" },
  ]);
  const invalid = await run(
    { kind: "rename_sheet", sheet: "Sales", name: "sheet1" },
    true,
    [first],
  );
  expect(invalid.error).toMatch(/in use/);
});
