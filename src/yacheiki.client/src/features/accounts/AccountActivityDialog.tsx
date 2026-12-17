import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItem,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { apiErrorMessage } from "../../shared/apiErrorMessage";
import { accountActivityKey, readAccountActivity } from "./accountsApi";
import { useUserPreferences } from "./userPreferences";

const methodNames = {
  0: "security.password",
  1: "auth.openId",
} as const;
const browsers = [
  [/\b(?:Edg|EdgA|EdgiOS)\//, "Microsoft Edge"],
  [/\b(?:OPR|OPiOS)\//, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\b(?:Firefox|FxiOS)\//, "Firefox"],
  [/\b(?:Chrome|CriOS)\//, "Chrome"],
  [/\bVersion\/\S+.*\bSafari\//, "Safari"],
] as const;

function browserName(userAgent: string) {
  return (
    browsers.find(([pattern]) => pattern.test(userAgent))?.[1] ?? userAgent
  );
}

export default function AccountActivityDialog({
  mode,
  userId,
  onClose,
}: {
  mode: "active" | "history";
  userId: string;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { preferences } = useUserPreferences();
  const id = useId();
  const queryKey = accountActivityKey(userId);
  const activity = useQuery({
    queryKey,
    queryFn: ({ signal }) => readAccountActivity(signal),
    retry: false,
  });
  const sessions = activity.data?.[mode];
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: preferences.timeZone,
  });

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={onClose} aria-labelledby={id}>
      <DialogTitle id={id}>{t(`security.${mode}`)}</DialogTitle>
      <DialogContent dividers>
        {activity.isPending && (
          <CircularProgress size={24} aria-label={t("common.loading")} />
        )}
        {activity.isError && (
          <Alert severity="error">{apiErrorMessage(activity.error, t)}</Alert>
        )}
        {sessions?.length === 0 && (
          <Typography color="text.secondary">
            {t(`security.empty.${mode}`)}
          </Typography>
        )}
        {sessions && sessions.length > 0 && (
          <List disablePadding>
            {sessions.map((session, index) => (
              <ListItem
                disableGutters
                divider={index < sessions.length - 1}
                key={session.id}
              >
                <ListItemText
                  primary={
                    <Stack
                      direction={{ xs: "column", sm: "row" }}
                      sx={{ justifyContent: "space-between", gap: 0.5 }}
                    >
                      <span>
                        {t(methodNames[session.method])}
                        {session.isCurrent &&
                          ` · ${t("security.currentSession")}`}
                      </span>
                      <Typography
                        component="time"
                        dateTime={session.signedInAt}
                        variant="body2"
                        color="text.secondary"
                      >
                        {date.format(new Date(session.signedInAt))}
                      </Typography>
                    </Stack>
                  }
                  secondary={
                    <>
                      {session.ipAddress && (
                        <Box component="span" sx={{ display: "block" }}>
                          <bdi dir="ltr">{session.ipAddress}</bdi>
                        </Box>
                      )}
                      {session.userAgent && (
                        <Box
                          component="span"
                          sx={{ display: "block", overflowWrap: "anywhere" }}
                          dir="auto"
                          title={session.userAgent}
                        >
                          {browserName(session.userAgent)}
                        </Box>
                      )}
                    </>
                  }
                  slotProps={{
                    primary: { component: "div" },
                    secondary: { component: "div" },
                  }}
                />
              </ListItem>
            ))}
          </List>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t("common.close")}</Button>
      </DialogActions>
    </Dialog>
  );
}
