import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { hasPendingEdits } from "./usePendingEdits";
import { documentsKey, path, write, type Workbook } from "./documentsApi";
import type { Editor } from "./openCalc";
import type { WorkbookStore } from "./workbookStore";

type Props = {
  id?: string;
  createdId?: string;
  createdBlank?: boolean;
  guestLink?: string;
  documentRevision?: number;
  editor?: Editor;
  store: WorkbookStore;
  token: string;
  setCreatedId?: (id?: string) => void;
};

export function useCreatedWorkbookCleanup({
  id,
  createdId,
  createdBlank,
  guestLink,
  documentRevision,
  editor,
  store,
  token,
  setCreatedId,
}: Props) {
  const query = useQueryClient();
  const changed = useRef(new Set<string>());
  const latest = useRef({ editor, token, setCreatedId });
  const cleanupTimers = useRef(new Map<string, number>());

  useEffect(() => {
    latest.current = { editor, token, setCreatedId };
  }, [editor, setCreatedId, token]);
  useEffect(() => {
    if (id && documentRevision && documentRevision > 0) {
      changed.current.add(id);
    }
  }, [documentRevision, id]);
  useEffect(() => {
    if (!id || id !== createdId || !createdBlank || guestLink) {
      return;
    }
    const timers = cleanupTimers.current;
    const changedIds = changed.current;
    const scheduled = timers.get(id);
    if (scheduled !== undefined) {
      window.clearTimeout(scheduled);
      timers.delete(id);
    }
    return () => {
      const timer = window.setTimeout(() => {
        timers.delete(id);
        const current = store.getState().document;
        if (
          current?.id !== id ||
          changedIds.has(id) ||
          current?.revision !== 0 ||
          hasPendingEdits(latest.current.editor)
        ) {
          return;
        }
        query.setQueriesData<Workbook[]>({ queryKey: documentsKey }, (items) =>
          items?.filter((item) => item.id !== id),
        );
        void write(path + "/" + id, latest.current.token, undefined, "DELETE")
          .then(() => {
            latest.current.setCreatedId?.();
            void query.invalidateQueries({ queryKey: documentsKey });
          })
          .catch(() => {
            void query.invalidateQueries({ queryKey: documentsKey });
          });
      }, 0);
      timers.set(id, timer);
    };
  }, [createdBlank, createdId, guestLink, id, query, store]);

  return {
    markChanged: () => {
      if (id) {
        changed.current.add(id);
      }
    },
  };
}
