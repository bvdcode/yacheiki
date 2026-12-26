import { useQueryClient } from "@tanstack/react-query";
import { useEffectEvent, useLayoutEffect, useState } from "react";
import { useStore } from "zustand";
import { sessionKey, type SessionStatus } from "../accounts/accountsApi";
import type { mountSheet } from "./openCalcSheet";
import { trackPresence, type Collaborator } from "./workbookPresence";
import { createWorkbookStore } from "./workbookStore";
import { synchronize } from "./workbookSync";

export function useWorkbookSync(
  editor: Awaited<ReturnType<typeof mountSheet>>["editor"] | undefined,
  id: string | undefined,
  session: SessionStatus,
  guestLink?: string,
) {
  const query = useQueryClient();
  const [members, setMembers] = useState<Collaborator[]>([]);
  const [store] = useState(createWorkbookStore);
  const state = useStore(store);
  const userId = session.user?.id ?? guestLink;
  const token = useEffectEvent(() => session.requestToken);
  useLayoutEffect(() => {
    if (!userId) {
      store.setState({ status: "locked", connection: "connecting" });
      return;
    }
    if (!editor || !id) {
      return;
    }
    const presence = trackPresence(editor, id, userId, setMembers, guestLink);
    return synchronize(
      editor,
      id,
      store,
      () => token(),
      () => void query.invalidateQueries({ queryKey: sessionKey }),
      presence,
      guestLink,
    );
  }, [editor, guestLink, id, query, store, userId]);
  return { ...state, store, members };
}
