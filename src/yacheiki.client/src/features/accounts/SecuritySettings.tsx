import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import { Button, Stack, Typography } from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  changeAccount,
  sessionKey,
  type SessionStatus,
  type SessionUser,
} from "./accountsApi";
import AccountActivityDialog from "./AccountActivityDialog";
import ChangePasswordDialog from "./ChangePasswordDialog";
import OpenIdButton from "./OpenIdButton";

const securityOptions = ["password", "active", "history"] as const;

export default function SecuritySettings({
  session,
  user,
}: {
  session: SessionStatus;
  user: SessionUser;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const canUsePassword = user.hasPassword && !session.disablePasswordSignIn;
  const [redirecting, setRedirecting] = useState(false);
  const [dialog, setDialog] = useState<(typeof securityOptions)[number] | null>(
    null,
  );
  const unlink = useMutation({
    meta: { errorTitle: "auth.unlinkError" },
    mutationFn: () =>
      changeAccount("/api/auth/openid/link", session.requestToken, "DELETE"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionKey }),
  });

  return (
    <>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        sx={{
          alignItems: { sm: "center" },
          justifyContent: "space-between",
          gap: 1.5,
        }}
      >
        <Stack spacing={0.5}>
          <Stack direction="row" sx={{ alignItems: "center", gap: 0.75 }}>
            <Typography>{t("auth.openId")}</Typography>
            {user.openIdLinked && (
              <CheckCircleOutlined
                color="success"
                fontSize="small"
                titleAccess={t("auth.linked")}
              />
            )}
          </Stack>
          {!user.openIdLinked && (
            <Typography variant="body2" color="text.secondary">
              {t(
                session.openIdEnabled
                  ? "auth.notLinked"
                  : "auth.openIdDisabled",
              )}
            </Typography>
          )}
        </Stack>
        {user.openIdLinked && canUsePassword && (
          <Button
            variant="outlined"
            onClick={() => unlink.mutate()}
            loading={unlink.isPending}
          >
            {t("auth.unlinkOpenId")}
          </Button>
        )}
        {!user.openIdLinked && session.openIdEnabled && (
          <OpenIdButton
            action="link"
            requestToken={session.requestToken}
            redirecting={redirecting}
            setRedirecting={setRedirecting}
            disabled={false}
          />
        )}
      </Stack>
      {securityOptions
        .filter((option) => option !== "password" || canUsePassword)
        .map((option) => (
          <Stack
            key={option}
            direction="row"
            sx={{
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1.5,
            }}
          >
            <Typography>{t(`security.${option}`)}</Typography>
            <Button onClick={() => setDialog(option)}>
              {t(option === "password" ? "security.change" : "security.view")}
            </Button>
          </Stack>
        ))}
      {dialog === "password" && canUsePassword && (
        <ChangePasswordDialog
          requestToken={session.requestToken}
          onClose={() => setDialog(null)}
        />
      )}
      {(dialog === "active" || dialog === "history") && (
        <AccountActivityDialog
          key={dialog}
          mode={dialog}
          requestToken={session.requestToken}
          userId={user.id}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
