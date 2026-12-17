import type { SxProps, Theme } from "@mui/material";

export const workbookCard: SxProps<Theme> = {
  position: "relative",
  display: "flex",
  flexDirection: "column",
  gap: 1,
  px: 2,
  py: 1.5,
  transition: (theme) => theme.transitions.create("border-color"),
  "&:hover, &:focus-within": { borderColor: "primary.main" },
  "& a": { color: "inherit", textDecoration: "none" },
  "& a::before": {
    content: '""',
    position: "absolute",
    inset: 0,
  },
};

export const cardActions: SxProps<Theme> = {
  position: "relative",
  mr: -1,
  opacity: 0,
  transition: (theme) =>
    theme.transitions.create("opacity", {
      duration: theme.transitions.duration.shorter,
    }),
  "li:hover &, li:has(:focus-visible) &": { opacity: 1 },
  "@media (hover: none)": { opacity: 1 },
  "@media (prefers-reduced-motion: reduce)": { transition: "none" },
};
