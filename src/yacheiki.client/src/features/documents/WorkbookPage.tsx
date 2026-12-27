import { useWorkbookAppearance } from "./useWorkbookAppearance";
import { mountSheet } from "./openCalcSheet";
import SharingDialog from "./SharingDialog";
import { useWorkbookSync } from "./useWorkbookSync";
import { documentId } from "./workbookStore";
import { useWorkbookCreation } from "./useWorkbookCreation";
import type { FileAction } from "./openCalcFile";
import DownloadOutlined from "@mui/icons-material/DownloadOutlined";
import { usePendingEdits } from "./usePendingEdits";
import { useCreatedWorkbookCleanup } from "./useCreatedWorkbookCleanup";
import { historyShortcut } from "./workbookHistory";
import { Alert, Box, IconButton, Tooltip } from "@mui/material";
import {
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import type { AccountPage } from "../accounts/AccountPageLayout";
import { AccountToolbarContext } from "../accounts/accountToolbarContext";
import PageProgress from "../../shared/PageProgress";
import usePageTitle from "../../shared/usePageTitle";
import { exportWorkbook } from "./openCalc";
import WorkbookSheetToolbar from "./WorkbookSheetToolbar";

export default function WorkbookPage({
  session,
  user,
  guestLink,
}: Pick<AccountPage, "session"> & {
  user?: AccountPage["user"];
  guestLink?: string;
}) {
  const { id: routeId } = useParams();
  const id = routeId && documentId(routeId);
  const token = session.requestToken;
  const toolbar = useContext(AccountToolbarContext);
  const setSheet = toolbar?.setSheet;
  const createdId = toolbar?.createdId;
  const createdBlank = toolbar?.createdBlank;
  const setCreatedId = toolbar?.setCreatedId;
  const [workspace, setWorkspace] =
    useState<Awaited<ReturnType<typeof mountSheet>>>();
  const { sheet, editor, controls } = workspace ?? {};
  const { t, i18n } = useTranslation();
  const {
    document,
    status: state,
    connection,
    store,
    members,
  } = useWorkbookSync(editor, id, session, guestLink);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [sharing, setSharing] = useState(false);
  const creation = useWorkbookCreation(token);
  const visible =
    !!document &&
    (!!session.user || !!guestLink) &&
    state !== "denied" &&
    state !== "locked";
  usePendingEdits(editor, store);
  const { markChanged } = useCreatedWorkbookCleanup({
    id,
    createdId,
    createdBlank,
    guestLink,
    documentRevision: document?.revision,
    editor,
    store,
    token,
    setCreatedId,
  });
  usePageTitle(visible ? document.title : undefined);
  const onFileAction = useEffectEvent((id: FileAction) => {
    if (!visible || !editor) {
      return;
    }
    if (
      editor.editSurface &&
      document.canEdit &&
      !editor.commit(editor.editSurface.value, false)
    ) {
      return;
    }
    switch (id) {
      case "workbook.new":
        creation.create();
        break;
      case "workbook.open":
        creation.open();
        break;
      case "workbook.download":
        exportWorkbook(editor.wasmApi(), document.title);
        break;
    }
  });
  useEffect(() => {
    if (!host) {
      return;
    }
    const controller = new AbortController();
    void mountSheet(
      host,
      controller.signal,
      i18n.language,
      (id) => onFileAction(id),
      !!guestLink,
    )
      .then((mounted) => {
        if (!controller.signal.aborted) {
          setWorkspace(mounted);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          store.setState({ status: "error" });
        }
      });
    return () => {
      controller.abort();
    };
  }, [guestLink, host, i18n, store]);
  useLayoutEffect(() => {
    if (visible && sheet) {
      setSheet?.(sheet);
      return () => setSheet?.(null);
    }
  }, [sheet, visible, setSheet]);

  useWorkbookAppearance(workspace, document?.canEdit);
  const failed = state === "error" || state === "denied";

  return (
    <>
      {sheet &&
        visible &&
        document &&
        createPortal(
          <WorkbookSheetToolbar
            sheet={sheet}
            workbook={document}
            token={token}
            saving={state === "saving"}
            connection={connection}
            state={state}
            members={members}
            user={user}
            controls={controls}
            onRenamed={(title) => {
              markChanged();
              store.setState(({ document }) => ({
                document: document && { ...document, title },
              }));
            }}
            onShare={() => setSharing(true)}
          />,
          sheet,
        )}
      <input {...creation.input} />
      {creation.errorKey && (
        <Alert severity="error" onClose={creation.reset}>
          {t(creation.errorKey)}
        </Alert>
      )}
      {sharing && visible && document && user && (
        <SharingDialog
          sharing={document}
          token={token}
          userId={user.id}
          close={() => setSharing(false)}
        />
      )}
      {(failed || state === "offline" || state === "draft") && (
        <Alert
          severity={failed ? "error" : "warning"}
          action={
            visible &&
            editor &&
            (state === "draft" || state === "error") && (
              <Tooltip title={t("docs.download")}>
                <IconButton
                  size="small"
                  color="inherit"
                  aria-label={t("docs.download")}
                  onClick={() =>
                    exportWorkbook(editor.wasmApi(), document.title)
                  }
                >
                  <DownloadOutlined fontSize="small" />
                </IconButton>
              </Tooltip>
            )
          }
        >
          {t("docs." + state)}
        </Alert>
      )}
      {(!document || state === "locked") && !failed && <PageProgress />}
      <Box
        ref={setHost}
        inert={!visible}
        aria-label={t("docs.editor")}
        onKeyDownCapture={(event) => {
          const command = historyShortcut(event.nativeEvent);
          if (command) {
            event.preventDefault();
            event.stopPropagation();
            if (document?.canEdit) {
              workspace?.run(command);
            }
          }
        }}
        sx={{
          flex: 1,
          minHeight: 0,
          position: visible ? "relative" : "absolute",
          inset: 0,
          visibility: visible ? "visible" : "hidden",
          "& > opencalc-sheet": { display: "block", height: "100%" },
        }}
      />
    </>
  );
}
