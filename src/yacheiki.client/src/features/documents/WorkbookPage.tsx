import { useColorScheme } from "@mui/material/styles";
import { mountSheet } from "./openCalcSheet";
import SharingDialog from "./SharingDialog";
import PersonAddAltOutlined from "@mui/icons-material/PersonAddAltOutlined";
import MoreHorizRounded from "@mui/icons-material/MoreHorizRounded";
import { usePendingEdits } from "./usePendingEdits";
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
import { useContext, useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import type { AccountPage } from "../accounts/AccountPageLayout";
import { AccountToolbarContext } from "../accounts/accountToolbarContext";
import { useUserPreferences } from "../accounts/userPreferences";
import PageProgress from "../../shared/PageProgress";
import usePageTitle from "../../shared/usePageTitle";
import DownloadRounded from "@mui/icons-material/DownloadRounded";
import { exportWorkbook, type Editor } from "./openCalc";
import { synchronize, type SyncState } from "./workbookSync";
import type { Workbook } from "./documentsApi";

export default function WorkbookPage({ session, user }: AccountPage) {
  const { id } = useParams();
  const [token] = useState(session.requestToken);
  const setSheet = useContext(AccountToolbarContext)?.setSheet;
  const [sheet, setElement] =
    useState<HTMLElementTagNameMap["opencalc-sheet"]>();
  const { mode } = useColorScheme();
  const { preferences } = useUserPreferences();
  const cellModeHidden = useMediaQuery("(max-width: 560px)");
  const { t, i18n } = useTranslation();
  const [editor, setEditor] = useState<Editor>();
  const [document, setDocument] = useState<Workbook>();
  const [state, setState] = useState<SyncState>("loading");
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [sharing, setSharing] = useState(false);
  const [moreTabs, setMoreTabs] = useState<HTMLButtonElement | null>(null);
  usePendingEdits(editor, state);
  usePageTitle(document?.title);
  useEffect(() => {
    if (!host) {
      return;
    }
    const controller = new AbortController();
    void mountSheet(host, controller.signal, i18n.language)
      .then(({ sheet, editor }) => {
        if (!controller.signal.aborted) {
          setElement(sheet);
          setEditor(editor);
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
    if (document) {
      sheet?.chrome({ toolbar: document.canEdit });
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
            <Tooltip title={t("docs.download")}>
              <IconButton
                slot="download"
                size="small"
                aria-label={t("docs.download")}
                onClick={() => {
                  if (editor) {
                    exportWorkbook(editor.wasmApi(), document.title);
                  }
                }}
              >
                <DownloadRounded fontSize="small" />
              </IconButton>
            </Tooltip>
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
