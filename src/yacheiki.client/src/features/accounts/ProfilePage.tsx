import { Avatar, Divider, Paper, Stack, Typography } from "@mui/material";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { settingsPageSurface } from "../../shared/pageLayout";
import usePageTitle from "../../shared/usePageTitle";
import LanguageSettings from "./LanguageSettings";
import SecuritySettings from "./SecuritySettings";
import TimeZoneSettings from "./TimeZoneSettings";
import ThemeSettings from "./ThemeSettings";
import type { SessionStatus, SessionUser } from "./accountsApi";

type Props = {
  session: SessionStatus;
  user: SessionUser;
};

export default function ProfilePage({ session, user }: Props) {
  const { t } = useTranslation();
  usePageTitle(t("auth.profileSettings"));
  const appearanceId = useId();
  const securityId = useId();
  return (
    <Paper variant="outlined" sx={settingsPageSurface}>
      <Stack spacing={3}>
        <Stack
          direction="row"
          sx={{ alignItems: "center", justifyContent: "space-between", gap: 2 }}
        >
          <Stack
            direction="row"
            sx={{ alignItems: "center", gap: 1.5, minWidth: 0 }}
          >
            <Avatar
              src={user.pictureUrl ?? undefined}
              slotProps={{ img: { alt: "", referrerPolicy: "no-referrer" } }}
              sx={{ width: 54, height: 54, fontSize: "1.3rem", flexShrink: 0 }}
              aria-hidden="true"
            >
              {Array.from(user.username)[0]?.toLocaleUpperCase()}
            </Avatar>
            <Stack sx={{ minWidth: 0 }}>
              <Typography
                component="h1"
                variant="h6"
                sx={{ overflowWrap: "anywhere" }}
              >
                {user.username}
              </Typography>
              {user.isAdmin && (
                <Typography variant="caption" color="text.secondary">
                  {t("auth.adminRole")}
                </Typography>
              )}
            </Stack>
          </Stack>
        </Stack>
        <Divider />

        <Stack component="section" aria-labelledby={appearanceId} spacing={1.5}>
          <Typography component="h2" variant="h6" id={appearanceId}>
            {t("profile.appearance")}
          </Typography>
          <ThemeSettings />
          <LanguageSettings />
          <TimeZoneSettings />
        </Stack>
        <Divider />

        <Stack component="section" aria-labelledby={securityId} spacing={1.5}>
          <Typography component="h2" variant="h6" id={securityId}>
            {t("profile.security")}
          </Typography>
          <SecuritySettings session={session} user={user} />
        </Stack>
      </Stack>
    </Paper>
  );
}
