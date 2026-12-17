import { Box, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import logo from "./assets/yacheiki.svg";

export default function Brand({
  heading,
  compact,
}: {
  heading?: string;
  compact?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
      <Box
        component="img"
        src={logo}
        alt=""
        sx={{
          width: compact ? 28 : 38,
          height: compact ? 28 : 38,
          flexShrink: 0,
        }}
      />
      {!compact && (
        <Typography
          component={heading ? "h1" : "span"}
          sx={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.055em" }}
        >
          {heading ?? t("appName")}
        </Typography>
      )}
    </Stack>
  );
}
