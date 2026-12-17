import { Box, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import logo from "./assets/yacheiki.svg";

export default function Brand({
  heading,
  iconOnly,
}: {
  heading?: string;
  iconOnly?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
      <Box
        component="img"
        src={logo}
        alt=""
        sx={{
          width: "var(--yacheiki-header-icon-size)",
          height: "var(--yacheiki-header-icon-size)",
          flexShrink: 0,
        }}
      />
      {!iconOnly && (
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
