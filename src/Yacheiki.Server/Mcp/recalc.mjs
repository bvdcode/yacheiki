// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

const maxRows = 1_048_576;
const maxColumns = 16_384;
const maxCells = 1000;
const packageDir = process.argv[2];
const engine = await import(
  pathToFileURL(join(packageDir, "casual_calc_wasm.js"))
);
const binary = await readFile(join(packageDir, "casual_calc_wasm_bg.wasm"));
engine.initSync({ module: binary });

class RequestError extends Error {}

function check(valid, message) {
  if (!valid) {
    throw new RequestError(message);
  }
}

function open({ snapshot, snapshotRevision, clientId }) {
  check(engine.protocol_version() === 13, "Unsupported workbook protocol.");
  if (snapshot) {
    engine.session_load_snapshot(Buffer.from(JSON.stringify(snapshot), "utf8"));
  } else {
    engine.session_new();
  }
  const participant = Number.parseInt(
    clientId.replaceAll("-", "").slice(0, 12),
    16,
  );
  engine.collab_begin(participant, snapshotRevision);
}

function apply({ operations, revision }) {
  for (const op of JSON.parse(operations)) {
    engine.collab_receive(JSON.stringify(op), revision);
  }
}

function position(address) {
  const match =
    typeof address === "string" &&
    /^([A-Z]{1,3})([1-9]\d{0,6})$/i.exec(address);
  check(match, "Provide an A1 cell address.");
  let column = 0;
  for (const char of match[1].toUpperCase()) {
    column = column * 26 + char.charCodeAt(0) - 64;
  }
  const row = Number(match[2]);
  check(
    column <= maxColumns && row <= maxRows,
    "Address outside A1:XFD1048576.",
  );
  return [row - 1, column - 1];
}

function address(row, column) {
  let name = "";
  for (let i = column + 1; i > 0; i = Math.floor((i - 1) / 26)) {
    name = String.fromCharCode(65 + ((i - 1) % 26)) + name;
  }
  return name + (row + 1);
}

function bounds(range) {
  check(typeof range === "string", "Provide a range such as A1:C10.");
  const parts = range.split(":");
  check(parts.length <= 2, "Provide a single range.");
  const [r, c] = position(parts[0]);
  const [lastRow, lastColumn] = position(parts.at(-1));
  check(lastRow >= r && lastColumn >= c, "Start the range at the top left.");
  check(
    (lastRow - r + 1) * (lastColumn - c + 1) <= maxCells,
    "Limit ranges to 1000 cells.",
  );
  return [r, c, lastRow, lastColumn];
}

function sheets() {
  return JSON.parse(engine.session_sheet_names());
}

function protectedSheet(index) {
  return JSON.parse(engine.session_sheet_protection(index)).on;
}

function listSheets() {
  return sheets().map((name, i) => {
    const { rows, cols } = JSON.parse(engine.session_used_bounds(i));
    return { name, rows, columns: cols, protected: protectedSheet(i) };
  });
}

function cell(sheet, row, column, value, hideInput) {
  return {
    address: address(row, column),
    input: hideInput
      ? undefined
      : engine.session_cell_input(sheet, row, column),
    value,
    kind: engine.session_cell_value_kind(sheet, row, column),
  };
}

function read(sheet, range) {
  const rect = bounds(range);
  const [r, c, lastRow, lastColumn] = rect;
  const displayed = new Map();
  for (const item of JSON.parse(engine.session_cells(sheet, ...rect))) {
    displayed.set(item.r * maxColumns + item.c, item.t);
  }
  const cells = [];
  const hide = protectedSheet(sheet);
  for (let row = r; row <= lastRow; row++) {
    for (let column = c; column <= lastColumn; column++) {
      const value = displayed.get(row * maxColumns + column) ?? "";
      const item = cell(sheet, row, column, value, hide);
      if (item.input || value) {
        cells.push(item);
      }
    }
  }
  return { range, cells };
}

function find(sheet, query, offset, limit) {
  check(
    typeof query === "string" && query.trim() && query.length <= 256,
    "Provide a search string of 1 to 256 characters.",
  );
  check(
    offset >= 0 && limit > 0 && limit <= 100,
    "Provide a nonnegative offset and a limit from 1 to 100.",
  );
  const all = JSON.parse(
    engine.session_find_opts(sheet, query, false, false, true, false, false),
  );
  const hide = protectedSheet(sheet);
  const cells = all.slice(offset, offset + limit).map(({ r, c }) => {
    const [item] = JSON.parse(engine.session_cells(sheet, r, c, r, c));
    return cell(sheet, r, c, item?.t ?? "", hide);
  });
  return { cells, hasMore: offset + limit < all.length };
}

function rename(sheet, name) {
  check(
    typeof name === "string" &&
      name.trim() &&
      name === name.trim() &&
      name.length <= 31 &&
      !/[\u0000-\u001f\\/?*:[\]]|^'|'$/.test(name),
    "Provide a valid sheet name of at most 31 characters.",
  );
  check(
    !sheets().some(
      (item, i) => i !== sheet && item.toLowerCase() === name.toLowerCase(),
    ),
    "Sheet name already in use.",
  );
  if (sheets()[sheet] !== name) {
    engine.session_rename_sheet(sheet, name);
    check(sheets()[sheet] === name, "Cannot rename sheet.");
  }
}

function write(sheet, cells) {
  check(
    Array.isArray(cells) && cells.length && cells.length <= maxCells,
    "Provide 1 to 1000 cells.",
  );
  const seen = new Set();
  for (const item of cells) {
    const [row, column] = position(item?.address);
    const key = row * maxColumns + column;
    check(!seen.has(key), "Provide each cell once.");
    seen.add(key);
    check(
      typeof item.input === "string" &&
        item.input.length <= 32767 &&
        !item.input.includes("\0"),
      "Invalid cell input.",
    );
    engine.session_set_cell(sheet, row, column, item.input);
  }
  return { cells: cells.length };
}

function edit(sheet, action) {
  const { kind, start, count } = action;
  switch (kind) {
    case "write_cells":
      return write(sheet, action.cells);
    case "clear_range":
      engine.session_clear_contents(sheet, ...bounds(action.range));
      return { range: action.range };
    case "rename_sheet":
      rename(sheet, action.name);
      return listSheets();
    case "duplicate_sheet":
      engine.session_duplicate_sheet(sheet);
      return listSheets();
    case "delete_sheet":
      check(sheets().length > 1, "Cannot delete the last sheet.");
      engine.session_delete_sheet(sheet);
      return listSheets();
  }
  const maximum = kind.endsWith("_rows") ? maxRows : maxColumns;
  check(
    start > 0 && count > 0 && count <= 1000 && start + count - 1 <= maximum,
    "Invalid start or count.",
  );
  switch (kind) {
    case "insert_rows":
      engine.session_insert_rows(sheet, start - 1, count);
      break;
    case "delete_rows":
      engine.session_delete_rows(sheet, start - 1, count);
      break;
    case "insert_columns":
      engine.session_insert_columns(sheet, start - 1, count);
      break;
    case "delete_columns":
      engine.session_delete_columns(sheet, start - 1, count);
      break;
    default:
      throw new RequestError("Unsupported operation.");
  }
  return { start, count };
}

function run(action) {
  if (action.kind === "list_sheets") {
    return listSheets();
  }
  if (action.kind === "add_sheet") {
    const index = engine.session_add_sheet();
    rename(index, action.name);
    return listSheets();
  }
  const sheet = sheets().indexOf(action.sheet);
  check(sheet >= 0, "Sheet not found. Use list_sheets for the exact name.");
  if (action.kind === "read_range") {
    return read(sheet, action.range);
  }
  if (action.kind === "find_cells") {
    return find(sheet, action.query, action.offset, action.limit);
  }
  check(!protectedSheet(sheet), "This sheet is protected.");
  return edit(sheet, action);
}

function processWorkbook(payload) {
  if (payload.action.kind === "snapshot") {
    const snapshot = engine.session_snapshot();
    check(
      snapshot.length <= 16 * 1024 * 1024,
      "Workbook snapshot is too large.",
    );
    return JSON.stringify({ result: JSON.parse(new TextDecoder().decode(snapshot)) });
  }
  const result = run(payload.action);
  const operations = [];
  for (
    let packet = engine.collab_flush();
    packet;
    packet = engine.collab_flush()
  ) {
    for (const op of JSON.parse(packet).ops) {
      operations.push(op);
    }
  }
  if (payload.editing) {
    check(operations.length > 0, "No changes to save.");
  }
  const response = JSON.stringify({ result, operations });
  check(
    response.length <= 4 * 1024 * 1024,
    "Result too large. Request fewer cells.",
  );
  return response;
}

try {
  let payload;
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of input) {
    if (payload) {
      apply(JSON.parse(line));
    } else {
      payload = JSON.parse(line);
      open(payload);
    }
  }
  process.stdout.write(processWorkbook(payload));
} catch (error) {
  const message =
    error instanceof RequestError
      ? error.message
      : "Cannot process this workbook or operation.";
  process.stdout.write(JSON.stringify({ error: message }));
}
