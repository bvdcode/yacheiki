import type { HubConnection } from "@microsoft/signalr";
import { participantColor } from "../../shared/theme";

type Range = { r0: number; c0: number; r1: number; c1: number };
type Cursor = Range & { sheet: number };
type Selection = { sheet: number; range: Range };
type Member = { id: string; name: string; pictureUrl: string | null };
type Participant = Member & { hue: number; cursor: Cursor };
export type Collaborator = Member & { color: string; jump(): void };
type Position = { sheet: number; selection: [number, number, number, number] };
type Marker = Collaborator & Position;

export type PresenceEditor = {
  state: { sheet: number };
  sheetNameAt(sheet: number): string | undefined;
  selRect(): Range;
  on(
    event: "selectionChanged",
    handler: (event: Selection) => void,
  ): () => void;
  collabRoster: Map<string, Marker>;
  draw(): void;
  jumpToParticipant(marker: Marker): void;
};

const cursorInterval = 100;

function position({ sheet, r0, c0, r1, c1 }: Cursor): Position {
  return { sheet, selection: [r0, c0, r1, c1] };
}

export function trackPresence(
  editor: PresenceEditor,
  documentId: string,
  userId: string,
  display: (members: Collaborator[]) => void,
) {
  const roster = editor.collabRoster;
  let connected: HubConnection | undefined;
  let ready = false;
  let joined = false;
  let generation = 0;
  let jumpTarget: string | undefined;
  let pending: Cursor | undefined;
  let timer: number | undefined;
  let frame: number | undefined;

  function repaint() {
    if (frame === undefined) {
      frame = requestAnimationFrame(() => {
        frame = undefined;
        editor.draw();
      });
    }
  }

  function jump(id: string) {
    const member = roster.get(id);
    jumpTarget = undefined;
    if (member) {
      // Presence can arrive before the batch that adds the participant's sheet.
      if (!editor.sheetNameAt(member.sheet)) {
        jumpTarget = id;
        return;
      }
      editor.jumpToParticipant(member);
    }
  }

  function replace(members: Participant[]) {
    if (!connected || !ready) {
      return;
    }
    roster.clear();
    for (const { id, name, pictureUrl, hue, cursor } of members) {
      if (id !== userId) {
        roster.set(id, {
          id,
          name,
          pictureUrl,
          color: participantColor(hue),
          jump: () => jump(id),
          ...position(cursor),
        });
      }
    }
    if (jumpTarget && !roster.has(jumpTarget)) {
      jumpTarget = undefined;
    }
    display([...roster.values()]);
    repaint();
  }

  function move(id: string, cursor: Cursor) {
    const member = roster.get(id);
    if (connected && member) {
      roster.set(id, { ...member, ...position(cursor) });
      repaint();
    }
  }

  function send() {
    timer = undefined;
    if (!connected || !joined || !pending) {
      return;
    }
    const current = generation;
    const cursor = pending;
    pending = undefined;
    void connected.send("MoveCursor", cursor).catch(() => retry(current));
    timer = window.setTimeout(send, cursorInterval);
  }

  const unsubscribe = editor.on("selectionChanged", ({ sheet, range }) => {
    if (connected && ready) {
      jumpTarget = undefined;
      pending = { sheet, ...range };
      if (timer === undefined) {
        send();
      }
    }
  });

  function retry(current: number) {
    if (current === generation) {
      void connected?.stop();
    }
  }

  function join() {
    if (!connected || !ready) {
      return;
    }
    const current = generation;
    const cursor = { sheet: editor.state.sheet, ...editor.selRect() };
    pending = undefined;
    void connected
      .invoke<boolean>("JoinDocument", documentId, cursor)
      .then((accepted) => {
        if (generation === current && accepted) {
          joined = true;
          send();
        }
      })
      .catch(() => retry(current));
  }

  function offline() {
    generation++;
    connected = undefined;
    jumpTarget = undefined;
    joined = false;
    pending = undefined;
    window.clearTimeout(timer);
    timer = undefined;
    if (roster.size) {
      roster.clear();
      display([]);
      repaint();
    }
  }

  return {
    bind(connection: HubConnection) {
      connection.on("PresenceChanged", replace);
      connection.on("CursorMoved", move);
    },
    online(connection: HubConnection) {
      connected = connection;
      join();
    },
    loaded() {
      if (!ready) {
        ready = true;
        join();
      }
      if (jumpTarget) {
        jump(jumpTarget);
      }
    },
    offline,
    dispose() {
      unsubscribe();
      offline();
      if (frame !== undefined) {
        cancelAnimationFrame(frame);
      }
    },
  };
}

export type WorkbookPresence = ReturnType<typeof trackPresence>;
