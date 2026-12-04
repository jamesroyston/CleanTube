import type { ThemeMode } from "@/lib/themePersistence";

/**
 * Matte monotone palette. Bars use solid `glass` (no blur). Primary is ink,
 * not blue, so buttons and selection stay in the same warm gray family.
 */
const brand = {
  light: {
    primary: "#3A3935",
    primaryContrast: "#F6F4EF",
    secondary: "#8A877F",
    secondaryContrast: "#F6F4EF",
    background: "#E7E4DE",
    paper: "#F6F4EF",
    text: "#2C2B28",
    fill: "#DDD9D2",
    glass: "#E7E4DE",
  },
  dark: {
    primary: "#E6E2D8",
    primaryContrast: "#1A1917",
    secondary: "#9C988F",
    secondaryContrast: "#1A1917",
    background: "#161614",
    paper: "#232220",
    text: "#E6E2D8",
    fill: "#2E2D2A",
    glass: "#161614",
  },
} as const;

const semantic = {
  light: {
    info: { main: "#6E7C86", contrastText: "#F6F4EF" },
    success: { main: "#6E8F78", contrastText: "#F6F4EF" },
    warning: { main: "#B08958", contrastText: "#1A1917" },
    error: { main: "#B4655D", contrastText: "#F6F4EF" },
  },
  dark: {
    info: { main: "#A8B4BC", contrastText: "#1A1917" },
    success: { main: "#8FB39A", contrastText: "#1A1917" },
    warning: { main: "#C9A36E", contrastText: "#1A1917" },
    error: { main: "#D39A94", contrastText: "#1A1917" },
  },
} as const;

export const lightPalette = {
  mode: "light" as const,
  primary: { main: brand.light.primary, contrastText: brand.light.primaryContrast },
  secondary: {
    main: brand.light.secondary,
    contrastText: brand.light.secondaryContrast,
  },
  ...semantic.light,
  background: { default: brand.light.background, paper: brand.light.paper },
  text: {
    primary: brand.light.text,
    secondary: "rgba(44, 43, 40, 0.58)",
  },
  divider: "#2C2B281F",
  action: {
    hover: "#7878801F",
    selected: "#78788029",
    disabled: "#3C3C4361",
    disabledBackground: "#78788014",
  },
  fill: brand.light.fill,
  glass: brand.light.glass,
  overlay: "#000000",
  scrim: "#000000",
};

export const darkPalette = {
  mode: "dark" as const,
  primary: { main: brand.dark.primary, contrastText: brand.dark.primaryContrast },
  secondary: {
    main: brand.dark.secondary,
    contrastText: brand.dark.secondaryContrast,
  },
  ...semantic.dark,
  background: { default: brand.dark.background, paper: brand.dark.paper },
  text: {
    primary: brand.dark.text,
    secondary: "rgba(230, 226, 216, 0.62)",
  },
  divider: "#E6E2D81F",
  action: {
    hover: "#7878803D",
    selected: "#78788052",
    disabled: "#EBEBF561",
    disabledBackground: "#78788029",
  },
  fill: brand.dark.fill,
  glass: brand.dark.glass,
  overlay: "#000000",
  scrim: "#000000",
};

export const lightColorScheme = { palette: lightPalette };
export const darkColorScheme = { palette: darkPalette };

export function getThemeMetaColors(mode: ThemeMode): {
  backgroundColor: string;
  themeColor: string;
} {
  const palette = mode === "dark" ? darkPalette : lightPalette;
  return {
    backgroundColor: palette.background.default,
    themeColor: palette.background.default,
  };
}
