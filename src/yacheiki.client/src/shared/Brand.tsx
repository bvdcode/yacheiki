import { Box, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import logo from "./assets/yacheiki.svg";

export default function Brand({ heading }: { heading?: string }) {
  const { t } = useTranslation();

  return (
    <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
      <Box
        component="img"
        src={logo}
        alt=""
        sx={{
          width: 38,
          height: 38,
          flexShrink: 0,
        }}
      />
      <Typography
        component={heading ? "h1" : "span"}
        sx={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.055em" }}
      >
        {heading ?? t("appName")}
      </Typography>
    </Stack>
  );
}
