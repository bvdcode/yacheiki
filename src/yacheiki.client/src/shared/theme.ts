import {
  createTheme,
  getLuminance,
  hslToRgb,
  type ThemeOptions,
} from "@mui/material/styles";
import { brandColors } from "./brandColors";

// OpenCalc uses white lettering on cursor labels in both color schemes.
export function participantColor(hue: number) {
  let low = 0;
  let high = 100;
  while (high - low > 0.25) {
    const mid = (low + high) / 2;
    if (getLuminance(`hsl(${hue}, 70%, ${mid}%)`) > 0.18) {
      high = mid;
    } else {
      low = mid;
    }
  }
  return hslToRgb(`hsl(${hue}, 70%, ${low}%)`);
}

type BrandPalette = {
  main: string;
  contrastText: string;
  ring: string;
  fieldBorder: string;
};

declare module "@mui/material/styles" {
  interface Palette {
    brand: BrandPalette;
  }

  interface PaletteOptions {
    brand?: BrandPalette;
  }
}

const options: ThemeOptions = {
  cssVariables: { colorSchemeSelector: "data-color-scheme" },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: '"DM Sans Variable", system-ui, sans-serif',
    h3: { fontSize: "2.45rem", fontWeight: 750, letterSpacing: "-0.055em" },
    h4: { fontSize: "1.9rem", fontWeight: 750, letterSpacing: "-0.045em" },
    h6: { fontWeight: 700, letterSpacing: "-0.025em" },
    subtitle1: { fontWeight: 700 },
    button: { textTransform: "none", fontWeight: 650 },
  },
  colorSchemes: {
    light: {
      palette: {
        primary: {
          main: "#155C50",
          light: brandColors.teal,
          contrastText: "#FFFFFF",
        },
        secondary: {
          main: "#82452E",
          light: brandColors.clay,
          contrastText: "#FFFFFF",
        },
        background: { default: brandColors.background, paper: "#FFFFFF" },
        text: { primary: "#142D27", secondary: "#46625A" },
        action: { selected: "#DEEDE4" },
        success: { main: "#216E4E" },
        warning: { main: "#8A5500" },
        error: { main: "#B83248" },
        brand: {
          main: "#E4F1E8",
          contrastText: "#142D27",
          ring: `${brandColors.teal}24`,
          fieldBorder: "#69877B",
        },
      },
    },
    dark: {
      palette: {
        primary: {
          main: "#8AD8B9",
          dark: brandColors.teal,
          contrastText: "#13231D",
        },
        secondary: {
          main: "#F0AD8C",
          dark: brandColors.clay,
          contrastText: "#13231D",
        },
        background: { default: "#111B18", paper: "#1A2823" },
        text: { primary: "#EEF8F2", secondary: "#ABC4B9" },
        action: { selected: "#29483B" },
        success: { main: "#73D9AA" },
        warning: { main: "#FFC56C" },
        error: { main: "#FF9BAA" },
        brand: {
          main: "#233B31",
          contrastText: "#EEF8F2",
          ring: `${brandColors.teal}32`,
          fieldBorder: "#769688",
        },
      },
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: (theme) => ({
        "html, body": { height: "100%" },
        html: {
          scrollbarColor: `${(theme.vars ?? theme).palette.text.secondary} transparent`,
          scrollbarWidth: "thin",
        },
        "#root": {
          "--yacheiki-header-height": theme.spacing(6),
          "--yacheiki-header-padding": theme.spacing(0.75),
          "--yacheiki-header-icon-size": theme.spacing(4),
          [theme.breakpoints.up("sm")]: {
            "--yacheiki-header-height": theme.spacing(7),
            "--yacheiki-header-padding": theme.spacing(1.5),
            "--yacheiki-header-icon-size": theme.spacing(4.5),
          },
          minHeight: "100%",
          display: "flex",
          flexDirection: "column",
        },
      }),
    },
    MuiAvatar: {
      styleOverrides: {
        root: ({ theme }) => ({
          color: (theme.vars || theme).palette.primary.main,
          backgroundColor: (theme.vars || theme).palette.action.selected,
          fontWeight: 700,
          fontSize: "0.9rem",
        }),
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
    },
    MuiLink: {
      defaultProps: { color: "secondary" },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        input: ({ theme }) => {
          const { background, text } = (theme.vars ?? theme).palette;
          return {
            "&&:is(:autofill, :-webkit-autofill)": {
              boxShadow: `inset 0 0 0 1000px ${background.paper}`,
              WebkitTextFillColor: text.primary,
              caretColor: text.primary,
            },
          };
        },
        notchedOutline: ({ theme }) => ({
          borderColor: (theme.vars || theme).palette.brand.fieldBorder,
        }),
      },
    },
  },
};

const theme = createTheme(options);
export const rtlTheme = createTheme({ ...options, direction: "rtl" });

export default theme;
