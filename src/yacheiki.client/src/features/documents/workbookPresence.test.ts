import { HubConnectionBuilder } from "@microsoft/signalr";
import { getContrastRatio } from "@mui/material/styles";
import { afterEach, expect, test, vi } from "vitest";
import { participantColor } from "../../shared/theme";
import {
  trackPresence,
  type Collaborator,
  type PresenceEditor,
} from "./workbookPresence";

const range = { r0: 1, c0: 2, r1: 1, c1: 4 };
const cursor = { sheet: 0, ...range };
const participant = {
  id: "other",
  name: "Reader",
  pictureUrl: null,
  hue: 232,
  cursor,
};

function setup(
  guestLink?: string,
  guestName?: (id: string) => string,
  userId = "me",
) {
  vi.useFakeTimers();
  const connection = new HubConnectionBuilder()
    .withUrl("https://yacheiki.test/api/documents/live")
    .build();
  const events = vi.spyOn(connection, "on");
  const send = vi.spyOn(connection, "send").mockResolvedValue();
  const join = vi.spyOn(connection, "invoke").mockResolvedValue(true);
  const unsubscribe = vi.fn();
  const roster: PresenceEditor["collabRoster"] = new Map();
  const editor = {
    state: { sheet: 0 },
    sheetNameAt: vi
      .fn<PresenceEditor["sheetNameAt"]>()
      .mockReturnValue("Sheet1"),
    selRect: () => range,
    collabRoster: roster,
    draw: vi.fn(),
    jumpToParticipant: vi.fn(),
    on: vi.fn<PresenceEditor["on"]>().mockReturnValue(unsubscribe),
  } satisfies PresenceEditor;
  const show = vi.fn<(members: Collaborator[]) => void>();
  const presence = trackPresence(
    editor,
    "book",
    userId,
    show,
    guestLink,
    guestName,
  );
  presence.bind(connection);
  function emit(name: string, ...args: (object | string)[]) {
    const event = events.mock.calls.find(([key]) => key === name);
    if (!event) {
      throw new Error(name);
    }
    event[1](...args);
  }
  presence.online(connection);
  const select = editor.on.mock.calls[0][1];
  return {
    presence,
    connection,
    select,
    editor,
    send,
    join,
    show,
    unsubscribe,
    emit,
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("join waits for the workbook and sends only the latest selection during a burst", async () => {
  const { presence, join, select, send, unsubscribe } = setup();
  expect(join).not.toHaveBeenCalled();
  presence.loaded();
  presence.loaded();
  expect(join).toHaveBeenCalledExactlyOnceWith("JoinDocument", "book", cursor);
  select({ sheet: 1, range });
  await vi.advanceTimersByTimeAsync(1);
  expect(send).toHaveBeenCalledExactlyOnceWith("MoveCursor", {
    ...cursor,
    sheet: 1,
  });
  select({ sheet: 2, range });
  select({ sheet: 3, range });
  await vi.advanceTimersByTimeAsync(100);
  expect(send).toHaveBeenCalledTimes(2);
  expect(send).toHaveBeenLastCalledWith("MoveCursor", { ...cursor, sheet: 3 });
  select({ sheet: 4, range });
  presence.dispose();
  await vi.advanceTimersByTimeAsync(300);
  expect(send).toHaveBeenCalledTimes(2);
  expect(unsubscribe).toHaveBeenCalledOnce();
});

test("jumps use the newest cursor and wait for the sheet to arrive", () => {
  const { presence, editor, emit, show } = setup();
  presence.loaded();
  emit("PresenceChanged", [participant, { ...participant, id: "me" }]);
  const peers = show.mock.calls[0][0];
  expect(peers).toHaveLength(1);
  editor.sheetNameAt.mockReturnValueOnce(undefined);
  emit("CursorMoved", "other", { ...cursor, sheet: 1 });
  peers[0].jump();
  expect(editor.jumpToParticipant).not.toHaveBeenCalled();
  emit("CursorMoved", "other", { ...cursor, sheet: 1, r1: 5 });
  presence.loaded();
  expect(editor.jumpToParticipant).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ sheet: 1, selection: [1, 2, 5, 4] }),
  );
  expect(show).toHaveBeenCalledOnce();
  presence.dispose();
});

test("guest participants receive a stable name based on their own link", () => {
  const { presence, emit, show } = setup(
    "guest-a",
    (id) => `Guest ${id}`,
    "guest-a",
  );
  presence.loaded();
  emit(
    "PresenceChanged",
    [
      { ...participant, id: "guest-b", name: null },
      { ...participant, id: "guest-a", name: null },
    ],
  );
  expect(show.mock.calls.at(-1)?.[0].map((member) => member.name)).toEqual([
    "Guest guest-b",
  ]);
  presence.dispose();
});

test("reconnection clears the old roster and announces the current sheet", async () => {
  const { presence, connection, join, editor, emit, show } = setup();
  presence.loaded();
  emit("PresenceChanged", [participant]);
  presence.offline();
  emit("PresenceChanged", [participant]);
  expect(editor.collabRoster.size).toBe(0);
  expect(show).toHaveBeenLastCalledWith([]);
  editor.state.sheet = 3;
  presence.online(connection);
  await vi.advanceTimersByTimeAsync(1);
  expect(join).toHaveBeenLastCalledWith("JoinDocument", "book", {
    ...cursor,
    sheet: 3,
  });
  presence.dispose();
});

test("an old join cannot send a cursor on the reconnected session", async () => {
  const { presence, connection, join, send, select } = setup();
  let acceptOld!: (accepted: boolean) => void;
  let acceptCurrent!: (accepted: boolean) => void;
  const old = new Promise<boolean>((resolve) => {
    acceptOld = resolve;
  });
  const current = new Promise<boolean>((resolve) => {
    acceptCurrent = resolve;
  });
  join.mockReturnValueOnce(old).mockReturnValueOnce(current);
  presence.loaded();
  presence.offline();
  presence.online(connection);
  select({ sheet: 2, range });

  acceptOld(true);
  await vi.advanceTimersByTimeAsync(1);
  expect(send).not.toHaveBeenCalled();

  acceptCurrent(true);
  await vi.advanceTimersByTimeAsync(1);
  expect(send).toHaveBeenCalledExactlyOnceWith("MoveCursor", {
    ...cursor,
    sheet: 2,
  });
  presence.dispose();
});

test("participant labels keep white text legible across all assigned hues", () => {
  for (let hue = 0; hue < 360; hue++) {
    expect(
      getContrastRatio(participantColor(hue), "rgb(255, 255, 255)"),
    ).toBeGreaterThanOrEqual(4.5);
  }
});
