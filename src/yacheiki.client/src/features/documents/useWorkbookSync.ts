import { useQueryClient } from "@tanstack/react-query";
import { useEffectEvent, useLayoutEffect, useMemo, useState } from "react";
import { useStore } from "zustand";
import { sessionKey, type SessionStatus } from "../accounts/accountsApi";
import type { mountSheet } from "./openCalcSheet";
import { trackPresence, type Collaborator } from "./workbookPresence";
import { createWorkbookStore } from "./workbookStore";
import { synchronize } from "./workbookSync";
import { useTranslation } from "react-i18next";
import { randomAnimalName } from "../../shared/i18n/randomAnimalName";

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
  const guestId = useMemo(
    () => (guestLink ? crypto.randomUUID() : undefined),
    [guestLink],
  );
  const userId = session.user?.id ?? guestId;
  const { t } = useTranslation();
  const guestName = useMemo(
    () => (guestLink ? (id: string) => randomAnimalName(t, id) : undefined),
    [guestLink, t],
  );
  const token = useEffectEvent(() => session.requestToken);
  useLayoutEffect(() => {
    if (!userId) {
      store.setState({ status: "locked", connection: "connecting" });
      return;
    }
    if (!editor || !id) {
      return;
    }
    const presence = trackPresence(
      editor,
      id,
      userId,
      setMembers,
      guestLink,
      guestName,
    );
    return synchronize(
      editor,
      id,
      store,
      () => token(),
      () => void query.invalidateQueries({ queryKey: sessionKey }),
      presence,
      guestLink,
      guestId,
    );
  }, [editor, guestId, guestLink, guestName, id, query, store, userId]);
  return { ...state, store, members };
}
