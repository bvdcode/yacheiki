import { useWorkbookAppearance } from "./useWorkbookAppearance";
import { mountSheet } from "./openCalcSheet";
import SharingDialog from "./SharingDialog";
import WorkbookTitle from "./WorkbookTitle";
import WorkbookParticipants from "./WorkbookParticipants";
import { useWorkbookSync } from "./useWorkbookSync";
import { documentId } from "./workbookStore";
import { useWorkbookCreation } from "./useWorkbookCreation";
import type { FileAction } from "./openCalcFile";
import ShareOutlined from "@mui/icons-material/ShareOutlined";
import CloudOffOutlined from "@mui/icons-material/CloudOffOutlined";
import DownloadOutlined from "@mui/icons-material/DownloadOutlined";
import MoreHorizRounded from "@mui/icons-material/MoreHorizRounded";
import KeyboardArrowDownRounded from "@mui/icons-material/KeyboardArrowDownRounded";
import { usePendingEdits } from "./usePendingEdits";
import { historyShortcut } from "./workbookHistory";
import {
  Alert,
  Box,
  IconButton,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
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
  const setSheet = useContext(AccountToolbarContext)?.setSheet;
  const [workspace, setWorkspace] =
    useState<Awaited<ReturnType<typeof mountSheet>>>();
  const { sheet, editor, controls } = workspace ?? {};
  const cellModeHidden = useMediaQuery("(max-width: 560px)");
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
  const [moreTabs, setMoreTabs] = useState<HTMLButtonElement | null>(null);
  const visible =
    !!document &&
    (!!session.user || !!guestLink) &&
    state !== "denied" &&
    state !== "locked";
  usePendingEdits(editor, store);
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
          <>
            <WorkbookTitle
              workbook={document}
              token={token}
              saving={state === "saving"}
              onRenamed={(title) =>
                store.setState(({ document }) => ({
                  document: document && { ...document, title },
                }))
              }
            />
            <IconButton
              slot="more-tabs"
              size="small"
              aria-label={t("docs.moreTabs")}
              aria-haspopup="menu"
              aria-expanded={!!moreTabs}
              onClick={(event) => setMoreTabs(event.currentTarget)}
            >
              <MoreHorizRounded fontSize="small" />
            </IconButton>
            {moreTabs && sheet.shadowRoot && (
              <Menu open anchorEl={moreTabs} onClose={() => setMoreTabs(null)}>
                {Array.from(
                  sheet.shadowRoot.querySelectorAll<HTMLButtonElement>(
                    ".rb-tab[aria-hidden=true]",
                  ),
                  (tab) => (
                    <MenuItem
                      key={tab.id}
                      onClick={() => {
                        setMoreTabs(null);
                        tab.click();
                      }}
                    >
                      {tab.textContent}
                    </MenuItem>
                  ),
                )}
              </Menu>
            )}
            {cellModeHidden && !document.canEdit && (
              <Typography
                slot="status"
                variant="caption"
                color="text.secondary"
                noWrap
                role="status"
                sx={{ flexShrink: 0 }}
              >
                {t("docs.read")}
              </Typography>
            )}
            {document.canEdit && (
              <Tooltip title={t("docs.showRibbon")}>
                <IconButton
                  slot="show-ribbon"
                  size="small"
                  aria-label={t("docs.showRibbon")}
                  onClick={() => controls?._toggleDisplay()}
                >
                  <KeyboardArrowDownRounded fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {connection === "offline" && !failed && state !== "offline" && (
              <Tooltip title={t("docs.disconnected")}>
                <Box
                  slot="actions"
                  role="status"
                  tabIndex={0}
                  sx={{ display: "flex" }}
                  aria-label={t("docs.disconnected")}
                >
                  <CloudOffOutlined fontSize="small" color="warning" />
                </Box>
              </Tooltip>
            )}
            <WorkbookParticipants members={members} />
            {document.isOwner && user && (
              <Tooltip title={t("docs.share")}>
                <IconButton
                  slot="actions"
                  size="small"
                  aria-label={t("docs.share")}
                  onClick={() => setSharing(true)}
                >
                  <ShareOutlined fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </>,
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
