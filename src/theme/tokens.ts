import type { ThemeMode } from "@/lib/themePersistence";

/**
 * Rich iOS colors on softened surfaces. Primary stays system blue. Text and
 * pages avoid pure black and pure white, which read as harsh on a phone screen.
 * Bars use solid `glass` so iOS does not stack its own PWA blur on a translucent bar.
 */
const brand = {
  light: {
    primary: "#007AFF",
    primaryContrast: "#F7F7F8",
    secondary: "#8E8E93",
    secondaryContrast: "#F7F7F8",
    background: "#F2F2F7",
    paper: "#F7F7F8",
    text: "#1C1C1E",
    fill: "#E5E5EA",
    glass: "#F2F2F7",
  },
  dark: {
    primary: "#0A84FF",
    primaryContrast: "#F2F2F4",
    secondary: "#8E8E93",
    secondaryContrast: "#141416",
    background: "#141416",
    paper: "#1E1E22",
    text: "#E8E8EA",
    fill: "#2A2A2E",
    glass: "#141416",
  },
} as const;

const semantic = {
  light: {
    info: { main: "#32ADE6", contrastText: "#F7F7F8" },
    success: { main: "#34C759", contrastText: "#F7F7F8" },
    warning: { main: "#FF9500", contrastText: "#1C1C1E" },
    error: { main: "#FF3B30", contrastText: "#F7F7F8" },
  },
  dark: {
    info: { main: "#64D2FF", contrastText: "#141416" },
    success: { main: "#30D158", contrastText: "#141416" },
    warning: { main: "#FF9F0A", contrastText: "#141416" },
    error: { main: "#FF453A", contrastText: "#141416" },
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
    secondary: "rgba(232, 232, 234, 0.64)",
  },
  divider: "#E8E8EA1F",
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
