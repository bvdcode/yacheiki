import { Autocomplete, Stack, TextField, Typography } from "@mui/material";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useUserPreferences } from "./userPreferences";

const timeZones = Intl.supportedValuesOf("timeZone");

export default function TimeZoneSettings() {
  const { t } = useTranslation();
  const { preferences, changePreference } = useUserPreferences();
  const id = useId();
  const value = preferences.timeZone;
  const options = [...new Set([value, "UTC", ...timeZones])];
  return (
    <Stack
      direction={{ xs: "column", sm: "row" }}
      sx={{
        alignItems: { sm: "center" },
        justifyContent: "space-between",
        gap: { xs: 0.25, sm: 1.5 },
      }}
    >
      <Typography component="label" htmlFor={id}>
        {t("profile.timeZone")}
      </Typography>
      <Autocomplete
        id={id}
        size="small"
        disableClearable
        options={options}
        value={value}
        slotProps={{ popupIndicator: { sx: { m: 0 } } }}
        sx={{ width: { xs: "100%", sm: 256 } }}
        onChange={(_, next) =>
          changePreference({ key: "timeZone", value: next })
        }
        renderInput={(params) => (
          <TextField
            {...params}
            variant="standard"
            slotProps={{
              ...params.slotProps,
              input: { ...params.slotProps.input, disableUnderline: true },
            }}
            sx={{ "& .MuiInputBase-input": { textAlign: { sm: "end" } } }}
          />
        )}
      />
    </Stack>
  );
}
