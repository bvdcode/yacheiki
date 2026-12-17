import Brightness4 from "@mui/icons-material/Brightness4";
import Brightness7 from "@mui/icons-material/Brightness7";
import SettingsBrightness from "@mui/icons-material/SettingsBrightness";
import {
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import { useColorScheme } from "@mui/material/styles";
import { useTranslation } from "react-i18next";
import { isThemeMode, rememberThemeMode } from "../../shared/themeMode";

export default function ThemeSettings() {
  const { t } = useTranslation();
  const { mode, setMode } = useColorScheme();

  return (
    <Stack
      direction="row"
      sx={{ alignItems: "center", justifyContent: "space-between", gap: 1.5 }}
    >
      <Typography>{t("profile.theme")}</Typography>
      <ToggleButtonGroup
        exclusive
        size="small"
        color="primary"
        value={mode ?? "system"}
        aria-label={t("profile.theme")}
        onChange={(_, value: string | null) => {
          if (value !== null && isThemeMode(value)) {
            rememberThemeMode(value);
            setMode(value);
          }
        }}
        sx={{
          gap: 0.5,
          "& .MuiToggleButtonGroup-grouped": { border: 0, borderRadius: 1 },
        }}
      >
        <ToggleButton value="light" aria-label={t("profile.lightTheme")}>
          <Tooltip title={t("profile.lightTheme")}>
            <Brightness7 fontSize="small" />
          </Tooltip>
        </ToggleButton>
        <ToggleButton value="system" aria-label={t("profile.systemTheme")}>
          <Tooltip title={t("profile.systemTheme")}>
            <SettingsBrightness fontSize="small" />
          </Tooltip>
        </ToggleButton>
        <ToggleButton value="dark" aria-label={t("profile.darkTheme")}>
          <Tooltip title={t("profile.darkTheme")}>
            <Brightness4 fontSize="small" />
          </Tooltip>
        </ToggleButton>
      </ToggleButtonGroup>
    </Stack>
  );
}
