import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../shared/apiRequest";
import {
  readLanguagePreference,
  rememberLanguagePreference,
  resolveLanguage,
} from "../../shared/i18n/languagePreference";
import {
  changeAccount,
  sessionKey,
  type SessionStatus,
  type SessionUser,
} from "./accountsApi";
import {
  UserPreferencesContext,
  type PreferenceChange,
  type UserPreferences,
} from "./userPreferences";

type PendingPreferences = Partial<
  Record<PreferenceChange["key"], PreferenceChange>
>;

export default function UserPreferencesProvider({
  user,
  children,
}: {
  user: SessionUser;
  children: ReactNode;
}) {
  const { i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [deviceLanguage] = useState(readLanguagePreference);
  const [pending, setPending] = useState<PendingPreferences>({});
  const session = queryClient.getQueryData<SessionStatus>(sessionKey);
  const preferences: UserPreferences = {
    language: deviceLanguage,
    ribbonLabels: "captions",
    scrollSpeed: "80",
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    ...(session?.user?.id === user.id ? session.user.preferences : undefined),
  };
  for (const change of Object.values(pending)) {
    Object.assign(preferences, { [change.key]: change.value });
  }
  const language = preferences.language;

  useLayoutEffect(() => {
    rememberLanguagePreference(language);
    void i18n.changeLanguage(resolveLanguage(language));
  }, [i18n, language]);

  const save = useMutation({
    meta: { errorTitle: "profile.preferencesSaveError" },
    scope: { id: `preferences-${user.id}` },
    retry: (failureCount, error) =>
      failureCount < 2 &&
      error instanceof ApiError &&
      (error.status === null || error.status >= 500),
    mutationFn: async (change: PreferenceChange) => {
      const session = queryClient.getQueryData<SessionStatus>(sessionKey);
      if (session?.user?.id === user.id) {
        await changeAccount(
          `/api/auth/preferences/${change.key}`,
          session.requestToken,
          "PUT",
          { value: change.value },
        );
      }
    },
    onSuccess: async (_, change) => {
      await queryClient.cancelQueries({ queryKey: sessionKey, exact: true });
      queryClient.setQueryData<SessionStatus>(sessionKey, (current) => {
        if (current?.user?.id !== user.id) {
          return current;
        }
        return {
          ...current,
          user: {
            ...current.user,
            preferences: {
              ...current.user.preferences,
              [change.key]: change.value,
            },
          },
        };
      });
    },
    onSettled: (_, _error, change) => {
      setPending((current) => {
        if (current[change.key] !== change) {
          return current;
        }
        const next = { ...current };
        delete next[change.key];
        return next;
      });
    },
  });

  function changePreference(change: PreferenceChange) {
    setPending((current) => ({
      ...current,
      [change.key]: change,
    }));
    return save.mutateAsync(change).catch(() => undefined);
  }

  return (
    <UserPreferencesContext value={{ preferences, changePreference }}>
      {children}
    </UserPreferencesContext>
  );
}
