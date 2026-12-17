import { Box, Container, Paper, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { SessionStatus } from "./accountsApi";
import Brand from "../../shared/Brand";
import logo from "../../shared/assets/yacheiki.svg";
import { pageMaxWidth, pagePadding } from "../../shared/pageLayout";

export default function AccountLayout({
  session,
  children,
}: {
  session: SessionStatus;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const compact =
    !session.setupRequired &&
    session.openIdEnabled &&
    session.disablePasswordSignIn;
  const compactPadding = { xs: 3, sm: 4 };

  return (
    <Container
      component="main"
      maxWidth={pageMaxWidth}
      sx={{
        flex: 1,
        display: "flex",
        alignItems: "center",
        px: pagePadding,
        py: { xs: 4, sm: 7 },
      }}
    >
      <Paper
        variant="outlined"
        sx={{
          width: "100%",
          overflow: "hidden",
          borderRadius: { xs: 2, md: 2.5 },
          display: "flex",
          minHeight: compact ? undefined : { md: 476 },
          maxWidth: compact ? 400 : undefined,
          mx: "auto",
        }}
      >
        {!compact && (
          <Stack
            aria-hidden="true"
            sx={{
              display: { xs: "none", md: "flex" },
              flexBasis: "43%",
              flexShrink: 0,
              alignItems: "center",
              justifyContent: "center",
              bgcolor: "brand.main",
              color: "brand.contrastText",
              position: "relative",
              overflow: "hidden",
            }}
          >
            <Box
              sx={{
                width: "82%",
                aspectRatio: 1,
                borderRadius: "50%",
                position: "absolute",
                border: 1,
                borderColor: "brand.ring",
                boxShadow: (theme) =>
                  `0 0 0 34px ${theme.vars?.palette.brand.ring}, 0 0 0 68px ${theme.vars?.palette.brand.ring}`,
              }}
            />
            <Stack sx={{ alignItems: "center", position: "relative", gap: 1 }}>
              <Box
                component="img"
                src={logo}
                alt=""
                sx={{
                  width: 160,
                  height: 160,
                }}
              />
              <Typography
                sx={{
                  fontSize: 43,
                  fontWeight: 800,
                  letterSpacing: "-0.06em",
                  lineHeight: 1,
                }}
              >
                {t("appName")}
              </Typography>
            </Stack>
          </Stack>
        )}
        <Stack
          sx={{
            width: "100%",
            minWidth: 0,
            justifyContent: "center",
            px: compact ? compactPadding : { xs: 3, sm: 5, md: 5.5 },
            py: compact ? compactPadding : { xs: 4, sm: 6 },
          }}
        >
          {compact ? (
            <Box sx={{ mb: 3 }}>
              <Brand
                heading={t("auth.brandedLoginTitle", { appName: t("appName") })}
              />
            </Box>
          ) : (
            <>
              <Box sx={{ display: { xs: "block", md: "none" }, mb: 3 }}>
                <Brand />
              </Box>
              <Typography component="h1" variant="h4" sx={{ mb: 3 }}>
                {t(
                  session.setupRequired ? "auth.setupTitle" : "auth.loginTitle",
                )}
              </Typography>
            </>
          )}
          {children}
        </Stack>
      </Paper>
    </Container>
  );
}
