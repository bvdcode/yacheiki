import {
  Avatar,
  Divider,
  Paper,
  Slider,
  Stack,
  Typography,
} from "@mui/material";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { settingsPageSurface } from "../../shared/pageLayout";
import usePageTitle from "../../shared/usePageTitle";
import LanguageSettings from "./LanguageSettings";
import McpSettings from "./McpSettings";
import PreferenceSelect from "./PreferenceSelect";
import SecuritySettings from "./SecuritySettings";
import TimeZoneSettings from "./TimeZoneSettings";
import ThemeSettings from "./ThemeSettings";
import type { SessionStatus, SessionUser } from "./accountsApi";
import { ribbonLabels, useUserPreferences } from "./userPreferences";

type Props = {
  session: SessionStatus;
  user: SessionUser;
};

export default function ProfilePage({ session, user }: Props) {
  const { t } = useTranslation();
  usePageTitle(t("auth.profileSettings"));
  const appearanceId = useId();
  const mcpId = useId();
  const securityId = useId();
  const { preferences, changePreference } = useUserPreferences();
  const [speed, setSpeed] = useState<number>();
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
          <PreferenceSelect
            label={t("profile.ribbonLabels")}
            value={preferences.ribbonLabels}
            options={ribbonLabels.map((value) => ({
              value,
              label: t("profile.ribbon." + value),
            }))}
            onChange={(selected) => {
              const value = ribbonLabels.find((item) => item === selected);
              if (value) {
                void changePreference({ key: "ribbonLabels", value });
              }
            }}
          />
          <Stack
            direction={{ xs: "column", sm: "row" }}
            sx={{
              alignItems: { sm: "center" },
              justifyContent: "space-between",
              gap: 1,
            }}
          >
            <Typography>{t("profile.scrollSpeed")}</Typography>
            <Stack
              direction="row"
              sx={{
                alignItems: "center",
                width: { xs: "100%", sm: 256 },
                gap: 2,
                pl: 1,
              }}
            >
              <Slider
                aria-label={t("profile.scrollSpeed")}
                size="small"
                min={10}
                max={150}
                step={5}
                value={speed ?? Number(preferences.scrollSpeed)}
                getAriaValueText={(value) => `${value}%`}
                onChange={(_, value) => setSpeed(value)}
                onChangeCommitted={(_, value) => {
                  setSpeed(undefined);
                  void changePreference({
                    key: "scrollSpeed",
                    value: String(value),
                  });
                }}
              />
              <Typography sx={{ minWidth: "5ch", textAlign: "end" }}>
                {speed ?? preferences.scrollSpeed}%
              </Typography>
            </Stack>
          </Stack>
        </Stack>
        <Divider />

        <Stack component="section" aria-labelledby={mcpId} spacing={1.5}>
          <Typography component="h2" variant="h6" id={mcpId}>
            {t("mcp.title")}
          </Typography>
          <McpSettings userId={user.id} requestToken={session.requestToken} />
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
