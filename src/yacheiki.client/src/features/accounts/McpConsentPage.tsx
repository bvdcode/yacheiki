import { Alert, Button, Paper, Stack, Typography } from "@mui/material";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { apiErrorMessage } from "../../shared/apiErrorMessage";
import PageProgress from "../../shared/PageProgress";
import { settingsPageSurface } from "../../shared/pageLayout";
import { mcpSettingsChannel, readMcpConsent, saveMcpConsent } from "./mcpApi";

export default function McpConsentPage({
  requestToken,
}: {
  requestToken: string;
}) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const request = params.get("request") ?? "";
  const consent = useQuery({
    queryKey: ["mcp-consent", request],
    enabled: Boolean(request),
    queryFn: ({ signal }) => readMcpConsent(request, signal),
    retry: false,
    gcTime: 0,
  });
  const { refetch } = consent;
  useEffect(() => {
    if (!request) {
      return;
    }
    const updates = new BroadcastChannel(mcpSettingsChannel);
    updates.onmessage = () => void refetch();
    return () => updates.close();
  }, [request, refetch]);
  const complete = useMutation({
    meta: { errorTitle: "mcp.consentError" },
    mutationFn: (approved: boolean) =>
      saveMcpConsent(request, requestToken, approved),
    onSuccess: ({ redirectUrl }) => window.location.assign(redirectUrl),
  });

  if (!request || consent.isError) {
    return (
      <Alert severity="error">
        {t("mcp.consentError")}
        {consent.error && ` ${apiErrorMessage(consent.error, t)}`}
      </Alert>
    );
  }
  const data = consent.data;
  if (!data) {
    return <PageProgress />;
  }
  return (
    <Paper variant="outlined" sx={settingsPageSurface}>
      <Stack spacing={2}>
        <Typography
          variant="h6"
          component="h1"
          sx={{ overflowWrap: "anywhere" }}
        >
          {t("mcp.connect", { name: data.clientName })}
        </Typography>
        <Typography>{t("mcp.access")}</Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ overflowWrap: "anywhere" }}
        >
          <bdi dir="ltr">{data.redirectUri}</bdi>
        </Typography>
        {!data.enabled && <Alert severity="info">{t("mcp.disabled")}</Alert>}
        <Stack
          direction="row"
          spacing={1}
          useFlexGap
          sx={{ justifyContent: "flex-end", flexWrap: "wrap" }}
        >
          <Button
            color="inherit"
            disabled={complete.isPending}
            onClick={() => complete.mutate(false)}
          >
            {t("mcp.deny")}
          </Button>
          {data.enabled ? (
            <Button
              variant="contained"
              loading={complete.isPending}
              onClick={() => complete.mutate(true)}
            >
              {t("mcp.allow")}
            </Button>
          ) : (
            <Button
              component={Link}
              to="/profile"
              target="_blank"
              rel="noopener"
            >
              {t("auth.profileSettings")}
            </Button>
          )}
        </Stack>
      </Stack>
    </Paper>
  );
}
