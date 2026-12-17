import { createContext, useContext } from "react";
import type { LanguagePreference } from "../../shared/i18n/languagePreference";

export const ribbonLabels = ["none", "captions", "full"] as const;

export type UserPreferences = {
  language: LanguagePreference;
  ribbonLabels: (typeof ribbonLabels)[number];
  scrollSpeed: string;
  timeZone: string;
};

type PreferenceKey = keyof UserPreferences;

export type PreferenceChange = {
  [Key in PreferenceKey]: { key: Key; value: UserPreferences[Key] };
}[PreferenceKey];

export const UserPreferencesContext = createContext<{
  preferences: UserPreferences;
  changePreference: (change: PreferenceChange) => Promise<void>;
} | null>(null);

export function useUserPreferences() {
  const context = useContext(UserPreferencesContext);
  if (context === null) {
    throw new Error("User preferences require an authenticated session.");
  }
  return context;
}
