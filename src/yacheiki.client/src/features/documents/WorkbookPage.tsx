import { useColorScheme } from "@mui/material/styles";
import { mountSheet } from "./openCalcSheet";
import SharingDialog from "./SharingDialog";
import TitleDialog from "./TitleDialog";
import { useWorkbookImport } from "./useWorkbookImport";
import type { FileAction } from "./openCalcFile";
import PersonAddAltOutlined from "@mui/icons-material/PersonAddAltOutlined";
import MoreHorizRounded from "@mui/icons-material/MoreHorizRounded";
import KeyboardArrowDownRounded from "@mui/icons-material/KeyboardArrowDownRounded";
import { usePendingEdits } from "./usePendingEdits";
import { historyShortcut } from "./workbookHistory";
import {
  Alert,
  Box,
  CircularProgress,
  IconButton,
  Menu,
  MenuItem,
  Stack,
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
import { useUserPreferences } from "../accounts/userPreferences";
import PageProgress from "../../shared/PageProgress";
import usePageTitle from "../../shared/usePageTitle";
import { exportWorkbook } from "./openCalc";
import { synchronize, type SyncState } from "./workbookSync";
import type { Workbook } from "./documentsApi";

export default function WorkbookPage({ session, user }: AccountPage) {
  const { id } = useParams();
  const [token] = useState(session.requestToken);
  const setSheet = useContext(AccountToolbarContext)?.setSheet;
  const [workspace, setWorkspace] =
    useState<Awaited<ReturnType<typeof mountSheet>>>();
  const { sheet, editor, controls } = workspace ?? {};
  const { mode } = useColorScheme();
  const { preferences } = useUserPreferences();
  const cellModeHidden = useMediaQuery("(max-width: 560px)");
  const { t, i18n } = useTranslation();
  const [document, setDocument] = useState<Workbook>();
  const [state, setState] = useState<SyncState>("loading");
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [sharing, setSharing] = useState(false);
  const [creating, setCreating] = useState(false);
  const upload = useWorkbookImport(token);
  const [moreTabs, setMoreTabs] = useState<HTMLButtonElement | null>(null);
  usePendingEdits(editor, state);
  usePageTitle(document?.title);
  const onFileAction = useEffectEvent((id: FileAction) => {
    if (!document || !editor || state === "denied") {
      return;
    }
    switch (id) {
      case "workbook.new":
        setCreating(true);
        break;
      case "workbook.open":
        upload.open();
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
    void mountSheet(host, controller.signal, i18n.language, (id) =>
      onFileAction(id),
    )
      .then((mounted) => {
        if (!controller.signal.aborted) {
          setWorkspace(mounted);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState("error");
        }
      });
    return () => {
      controller.abort();
    };
  }, [host, i18n]);

  const visible = !!document && state !== "denied";
  useLayoutEffect(() => {
    if (visible && sheet) {
      setSheet?.(sheet);
      return () => setSheet?.(null);
    }
  }, [sheet, visible, setSheet]);

  useLayoutEffect(() => {
    sheet?.setColorScheme(mode === "light" || mode === "dark" ? mode : "auto");
  }, [mode, sheet]);

  useLayoutEffect(() => {
    editor?.setScrollSpeed(Number(preferences.scrollSpeed) / 100);
  }, [editor, preferences.scrollSpeed]);

  useLayoutEffect(() => {
    controls?.setLabels(preferences.ribbonLabels);
  }, [controls, preferences.ribbonLabels]);

  useLayoutEffect(() => {
    if (document) {
      sheet?.toggleAttribute("data-viewer", !document.canEdit);
    }
  }, [sheet, document]);

  useEffect(() => {
    if (editor && id) {
      return synchronize(editor, id, token, setState, setDocument);
    }
  }, [editor, id, token]);

  useEffect(() => {
    editor?.setLocale(i18n.language);
  }, [editor, i18n.language]);
  const failed = state === "error" || state === "denied";

  return (
    <>
      {sheet &&
        visible &&
        document &&
        createPortal(
          <>
            <Stack
              slot="title"
              direction="row"
              spacing={0.5}
              sx={{ alignItems: "center", minWidth: 0, px: 0.5 }}
            >
              <Typography
                variant="body2"
                noWrap
                title={document.title}
                sx={{ fontWeight: 600 }}
              >
                {document.title}
              </Typography>
              {document.canEdit && (
                <Box sx={{ display: "flex", width: 16, flexShrink: 0 }}>
                  {state === "saving" && (
                    <CircularProgress
                      size={16}
                      disableShrink
                      aria-label={t("docs.saving")}
                    />
                  )}
                </Box>
              )}
            </Stack>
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
            {document.isOwner && (
              <Tooltip title={t("docs.share")}>
                <IconButton
                  slot="actions"
                  size="small"
                  aria-label={t("docs.share")}
                  onClick={() => setSharing(true)}
                >
                  <PersonAddAltOutlined fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </>,
          sheet,
        )}
      <input {...upload.input} />
      {upload.error && (
        <Alert severity="error" onClose={upload.reset}>
          {t("docs.importError")}
        </Alert>
      )}
      {creating && visible && (
        <TitleDialog
          editing="new"
          token={token}
          close={() => setCreating(false)}
        />
      )}
      {sharing && visible && document && (
        <SharingDialog
          sharing={document}
          token={token}
          userId={user.id}
          close={() => setSharing(false)}
        />
      )}
      {(failed || state === "offline") && (
        <Alert severity={failed ? "error" : "warning"}>
          {t("docs." + state)}
        </Alert>
      )}
      {!document && !failed && <PageProgress />}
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
