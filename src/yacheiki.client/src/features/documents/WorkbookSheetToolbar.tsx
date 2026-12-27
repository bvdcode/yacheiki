import CloudOffOutlined from "@mui/icons-material/CloudOffOutlined";
import KeyboardArrowDownRounded from "@mui/icons-material/KeyboardArrowDownRounded";
import MoreHorizRounded from "@mui/icons-material/MoreHorizRounded";
import ShareOutlined from "@mui/icons-material/ShareOutlined";
import {
  Box,
  IconButton,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { AccountPage } from "../accounts/AccountPageLayout";
import type { Workbook } from "./documentsApi";
import { mountSheet } from "./openCalcSheet";
import WorkbookParticipants from "./WorkbookParticipants";
import WorkbookTitle from "./WorkbookTitle";
import type { Collaborator } from "./workbookPresence";
import type { SyncState } from "./workbookStore";

type Props = {
  sheet: HTMLElement;
  workbook: Workbook;
  token: string;
  saving: boolean;
  connection: "connecting" | "online" | "offline";
  state: SyncState;
  members: Collaborator[];
  user?: AccountPage["user"];
  controls?: Awaited<ReturnType<typeof mountSheet>>["controls"];
  onRenamed: (title: string) => void;
  onShare: () => void;
};

export default function WorkbookSheetToolbar({
  sheet,
  workbook,
  token,
  saving,
  connection,
  state,
  members,
  user,
  controls,
  onRenamed,
  onShare,
}: Props) {
  const { t } = useTranslation();
  const [moreTabs, setMoreTabs] = useState<HTMLButtonElement | null>(null);
  const cellModeHidden = useMediaQuery("(max-width: 560px)");
  const failed = state === "error" || state === "denied";

  return (
    <>
      <WorkbookTitle
        workbook={workbook}
        token={token}
        saving={saving}
        onRenamed={onRenamed}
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
      {cellModeHidden && !workbook.canEdit && (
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
      {workbook.canEdit && (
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
      {workbook.isOwner && user && (
        <Tooltip title={t("docs.share")}>
          <IconButton
            slot="actions"
            size="small"
            aria-label={t("docs.share")}
            onClick={onShare}
          >
            <ShareOutlined fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
    </>
  );
}
