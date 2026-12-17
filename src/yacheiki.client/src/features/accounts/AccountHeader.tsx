import AdminPanelSettingsOutlined from "@mui/icons-material/AdminPanelSettingsOutlined";
import LogoutOutlined from "@mui/icons-material/LogoutOutlined";
import PersonOutlined from "@mui/icons-material/PersonOutlined";
import {
  AppBar,
  Avatar,
  Box,
  CircularProgress,
  Container,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Toolbar,
  Typography,
  useTheme,
} from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import Brand from "../../shared/Brand";
import { pageMaxWidth, pagePadding } from "../../shared/pageLayout";
import {
  changeAccount,
  sessionKey,
  type SessionStatus,
  type SessionUser,
} from "./accountsApi";

const releasesUrl = "https://github.com/bvdcode/yacheiki/releases";

type Props = {
  session: SessionStatus;
  user: SessionUser;
  onLogout: () => void;
  confirmLogout: () => boolean;
  expanded?: boolean;
  pageToolbarRef: Ref<HTMLDivElement>;
};

export default function AccountHeader({
  session,
  user,
  onLogout,
  confirmLogout,
  expanded,
  pageToolbarRef,
}: Props) {
  const { t } = useTranslation();
  const menuEdge = useTheme().direction === "rtl" ? "left" : "right";
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const open = anchor !== null;
  const version: string | undefined = import.meta.env.VITE_APP_VERSION;
  const releaseVersion = version && version !== "0.0.0-dev" ? version : null;
  const versionLabel = releaseVersion
    ? `v${releaseVersion}`
    : import.meta.env.DEV
      ? "dev"
      : null;
  const versionUrl = releaseVersion
    ? `${releasesUrl}/tag/v${encodeURIComponent(releaseVersion)}`
    : releasesUrl;

  const logout = useMutation({
    meta: { errorTitle: "auth.logoutError" },
    mutationFn: () =>
      changeAccount("/api/auth/logout", session.requestToken, "POST"),
    onSuccess: async () => {
      setAnchor(null);
      onLogout();
      queryClient.removeQueries({ queryKey: ["documents"] });
      await queryClient.resetQueries({ queryKey: sessionKey, exact: true });
      void navigate("/", { replace: true });
    },
  });

  function close() {
    if (!logout.isPending) {
      setAnchor(null);
    }
  }

  return (
    <AppBar
      position="sticky"
      color="inherit"
      elevation={0}
      sx={{
        bgcolor: "background.paper",
        borderBottom: 1,
        borderColor: "divider",
      }}
    >
      <Container
        maxWidth={expanded ? "xl" : pageMaxWidth}
        sx={{ px: pagePadding }}
      >
        <Toolbar
          disableGutters
          sx={{
            justifyContent: "space-between",
            gap: { xs: 0.5, sm: 1 },
            "&:has([data-account-toolbar-page] > *) [data-toolbar-brand] span":
              {
                display: { xs: "none", sm: "block" },
              },
            minHeight: {
              xs: "var(--yacheiki-account-toolbar-height)",
              sm: "var(--yacheiki-account-toolbar-height)",
            },
          }}
        >
          <Box
            component={Link}
            to="/"
            aria-label={t("appName")}
            data-toolbar-brand
            sx={{
              color: "inherit",
              textDecoration: "none",
              WebkitTapHighlightColor: "transparent",
              borderRadius: 1,
              flexShrink: 0,
            }}
          >
            <Brand />
          </Box>

          <Box
            ref={pageToolbarRef}
            data-account-toolbar-page
            sx={{
              minWidth: 0,
              flex: 1,
              "&:empty": { display: "block" },
            }}
          />

          <Stack
            direction="row"
            spacing={{ xs: 0.25, sm: 0.75 }}
            sx={{
              alignItems: "center",
              flexShrink: 0,
              py: { xs: 0.75, sm: 0 },
            }}
          >
            <IconButton
              id="account-menu-button"
              aria-label={t("auth.accountMenu")}
              title={t("auth.accountMenu")}
              aria-haspopup="menu"
              aria-controls={open ? "account-menu" : undefined}
              aria-expanded={open}
              onClick={(event) => setAnchor(event.currentTarget)}
              sx={{ p: 0.25, flexShrink: 0 }}
            >
              <Avatar
                src={user.pictureUrl ?? undefined}
                slotProps={{ img: { alt: "", referrerPolicy: "no-referrer" } }}
                aria-hidden="true"
              >
                {Array.from(user.username)[0]?.toLocaleUpperCase()}
              </Avatar>
            </IconButton>
          </Stack>
          <Menu
            anchorEl={anchor}
            open={open}
            onClose={close}
            anchorOrigin={{ vertical: "bottom", horizontal: menuEdge }}
            transformOrigin={{ vertical: "top", horizontal: menuEdge }}
            slotProps={{
              list: {
                id: "account-menu",
                "aria-labelledby": "account-menu-button",
              },
              paper: { sx: { minWidth: 216, mt: 0.75 } },
            }}
          >
            <Box sx={{ px: 2, py: 1, maxWidth: 240 }}>
              <Typography variant="subtitle2" noWrap>
                {user.username}
              </Typography>
            </Box>
            <Divider sx={{ mb: 0.5 }} />
            <MenuItem
              component={Link}
              to="/profile"
              onClick={close}
              disabled={logout.isPending}
            >
              <ListItemIcon>
                <PersonOutlined fontSize="small" />
              </ListItemIcon>
              <ListItemText>{t("auth.profileSettings")}</ListItemText>
            </MenuItem>
            {user.isAdmin && (
              <MenuItem
                component={Link}
                to="/admin"
                onClick={close}
                disabled={logout.isPending}
              >
                <ListItemIcon>
                  <AdminPanelSettingsOutlined fontSize="small" />
                </ListItemIcon>
                <ListItemText>{t("auth.admin")}</ListItemText>
              </MenuItem>
            )}
            <Divider />
            <MenuItem
              onClick={() => {
                if (confirmLogout()) {
                  logout.mutate();
                }
              }}
              disabled={logout.isPending}
              aria-busy={logout.isPending}
              sx={{ color: "error.main" }}
            >
              <ListItemIcon sx={{ color: "inherit" }}>
                {logout.isPending ? (
                  <CircularProgress size={18} color="inherit" />
                ) : (
                  <LogoutOutlined fontSize="small" />
                )}
              </ListItemIcon>
              <ListItemText>{t("auth.logout")}</ListItemText>
            </MenuItem>
            {versionLabel && <Divider />}
            {versionLabel && (
              <MenuItem
                component="a"
                href={versionUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={close}
                disabled={logout.isPending}
                sx={{
                  justifyContent: "center",
                  color: "text.secondary",
                  minHeight: 32,
                }}
              >
                <Typography component="span" variant="caption" dir="ltr">
                  {versionLabel}
                </Typography>
              </MenuItem>
            )}
          </Menu>
        </Toolbar>
      </Container>
    </AppBar>
  );
}
