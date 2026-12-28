import { useContext, useEffect, useLayoutEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useBeforeUnload, useBlocker } from "react-router-dom";
import { AccountToolbarContext } from "../accounts/accountToolbarContext";
import type { Editor } from "./openCalc";
import type { WorkbookStore } from "./workbookStore";

export function hasPendingEdits(editor?: Editor) {
  return (
    !!editor &&
    ((editor.editSurface?.value ?? editor.editOriginal) !== editor.editOriginal ||
      editor.wasmApi().collab_unacknowledged())
  );
}

export function finishEditing(
  editor: Editor | undefined,
  store: WorkbookStore,
  discard: () => boolean,
): Promise<boolean> {
  if (!editor || !hasPendingEdits(editor)) {
    return Promise.resolve(true);
  }
  const state = store.getState();
  if (state.status === "locked") {
    return Promise.resolve(false);
  }
  if (
    state.status === "denied" ||
    state.status === "error" ||
    state.status === "draft"
  ) {
    return Promise.resolve(discard());
  }
  if (
    editor.editSurface &&
    state.document?.canEdit &&
    !editor.commit(editor.editSurface.value, false)
  ) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    const check = () => {
      const { status } = store.getState();
      if (status === "locked") {
        unsubscribe();
        resolve(false);
      } else if (!hasPendingEdits(editor)) {
        unsubscribe();
        resolve(true);
      } else if (
        status === "offline" ||
        status === "denied" ||
        status === "error" ||
        status === "draft"
      ) {
        unsubscribe();
        resolve(discard());
      } else if (editor.editSurface) {
        unsubscribe();
        resolve(false);
      }
    };
    const unsubscribe = store.subscribe(check);
    check();
  });
}

export function usePendingEdits(
  editor: Editor | undefined,
  store: WorkbookStore,
) {
  const { t } = useTranslation();
  const setGuard = useContext(AccountToolbarContext)?.setGuard;
  const blocker = useBlocker(() => hasPendingEdits(editor));
  const guard = useMemo(
    () => ({
      hasPending: () => hasPendingEdits(editor),
      confirm: () =>
        finishEditing(editor, store, () =>
          window.confirm(t("docs.leaveUnsaved")),
        ),
    }),
    [editor, store, t],
  );

  useBeforeUnload((event) => {
    if (hasPendingEdits(editor)) {
      event.preventDefault();
    }
  });

  useLayoutEffect(() => {
    setGuard?.(guard);
    return () => setGuard?.(null);
  }, [setGuard, guard]);

  useEffect(() => {
    if (blocker.state !== "blocked") {
      return;
    }
    let active = true;
    void guard.confirm().then((leave) => {
      if (active) {
        if (leave) {
          blocker.proceed();
        } else {
          blocker.reset();
        }
      }
    });
    return () => {
      active = false;
    };
  }, [blocker, guard]);
}
