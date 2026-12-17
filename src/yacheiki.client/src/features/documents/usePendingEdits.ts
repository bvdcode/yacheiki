import { useContext, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useBeforeUnload, useBlocker } from "react-router-dom";
import { AccountToolbarContext } from "../accounts/accountToolbarContext";
import type { Editor } from "./openCalc";
import type { SyncState } from "./workbookSync";

export function usePendingEdits(editor: Editor | undefined, state: SyncState) {
  const { t } = useTranslation();
  const setGuard = useContext(AccountToolbarContext)?.setGuard;
  const pending = () => editor?.wasmApi().collab_unacknowledged() === true;
  const blocker = useBlocker(pending);

  useBeforeUnload((event) => {
    if (pending()) {
      event.preventDefault();
    }
  });

  useEffect(() => {
    if (!setGuard) {
      return;
    }
    setGuard({
      confirm: () =>
        !editor?.wasmApi().collab_unacknowledged() ||
        window.confirm(t("docs.leaveUnsaved")),
    });
    return () => {
      setGuard(null);
    };
  }, [setGuard, editor, t]);

  useEffect(() => {
    if (blocker.state !== "blocked") {
      return;
    }
    if (!editor?.wasmApi().collab_unacknowledged()) {
      blocker.proceed();
    } else if (state === "offline" || state === "denied" || state === "error") {
      if (window.confirm(t("docs.leaveUnsaved"))) {
        blocker.proceed();
      } else {
        blocker.reset();
      }
    }
  }, [blocker, editor, state, t]);
}
