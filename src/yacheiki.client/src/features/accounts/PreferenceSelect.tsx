import {
  Box,
  FormControl,
  MenuItem,
  Select,
  Stack,
  Typography,
} from "@mui/material";
import { useId } from "react";

type Props = {
  label: string;
  value: string;
  options: { value: string; label: string; language?: string }[];
  onChange: (value: string) => void;
};

export default function PreferenceSelect({
  label,
  value,
  options,
  onChange,
}: Props) {
  const labelId = useId();
  return (
    <Stack
      direction={{ xs: "column", sm: "row" }}
      sx={{
        alignItems: { sm: "center" },
        justifyContent: "space-between",
        gap: { xs: 0.25, sm: 1.5 },
      }}
    >
      <Typography id={labelId}>{label}</Typography>
      <FormControl
        size="small"
        variant="standard"
        sx={{ width: { xs: "100%", sm: 256 } }}
      >
        <Select
          labelId={labelId}
          disableUnderline
          sx={{
            "& .MuiSelect-select": {
              textAlign: { sm: "end" },
              paddingInlineStart: 0,
            },
          }}
          value={value}
          onChange={({ target }) => onChange(target.value)}
        >
          {options.map((option) => (
            <MenuItem key={option.value} value={option.value}>
              <Box component="span" lang={option.language} dir="auto">
                {option.label}
              </Box>
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    </Stack>
  );
}
