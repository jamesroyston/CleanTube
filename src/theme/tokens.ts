import type { ThemeMode } from "@/lib/themePersistence";

/**
 * iOS system palette. Chrome uses `glass` (tinted, blurred). Reading surfaces
 * use the solid grouped backgrounds. Accent is system blue.
 */
const brand = {
  light: {
    primary: "#007AFF",
    primaryContrast: "#FFFFFF",
    secondary: "#8E8E93",
    secondaryContrast: "#FFFFFF",
    background: "#F2F2F7",
    paper: "#FFFFFF",
    text: "#000000",
    fill: "#E5E5EA",
    glass: "rgba(255, 255, 255, 0.78)",
  },
  dark: {
    primary: "#0A84FF",
    primaryContrast: "#FFFFFF",
    secondary: "#8E8E93",
    secondaryContrast: "#FFFFFF",
    background: "#000000",
    paper: "#1C1C1E",
    text: "#FFFFFF",
    fill: "#2C2C2E",
    glass: "rgba(28, 28, 30, 0.82)",
  },
} as const;

const semantic = {
  light: {
    info: { main: "#32ADE6", contrastText: "#FFFFFF" },
    success: { main: "#34C759", contrastText: "#FFFFFF" },
    warning: { main: "#FF9500", contrastText: "#000000" },
    error: { main: "#FF3B30", contrastText: "#FFFFFF" },
  },
  dark: {
    info: { main: "#64D2FF", contrastText: "#000000" },
    success: { main: "#30D158", contrastText: "#000000" },
    warning: { main: "#FF9F0A", contrastText: "#000000" },
    error: { main: "#FF453A", contrastText: "#000000" },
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
    secondary: "rgba(60, 60, 67, 0.6)",
  },
  divider: "#3C3C434A",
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
    secondary: "rgba(235, 235, 245, 0.6)",
  },
  divider: "#545458A6",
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
