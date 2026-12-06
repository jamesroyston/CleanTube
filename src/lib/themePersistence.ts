export const THEME_MODE_STORAGE_KEY = "cleantube-theme";
export const THEME_MODE_COOKIE = "cleantube-theme";

/** Legacy keys — cleared on load when migrating off palette presets. */
export const LEGACY_THEME_DARK_PRESET_STORAGE_KEY = "cleantube-theme-dark-preset";
export const LEGACY_THEME_LIGHT_PRESET_STORAGE_KEY = "cleantube-theme-light-preset";
export const LEGACY_THEME_DARK_PRESET_COOKIE = "cleantube-theme-dark-preset";
export const LEGACY_THEME_LIGHT_PRESET_COOKIE = "cleantube-theme-light-preset";

export type ThemeMode = "light" | "dark";

/** `system` follows the device appearance. Light and dark stay fixed. */
export type ThemePreference = ThemeMode | "system";

export type InitialThemeSettings = {
  /** Stored choice. System resolves to light or dark on the device. */
  preference: ThemePreference;
  /**
   * Light or dark for the server render. System has no device preference
   * here, so the first paint uses dark until the boot script resolves it.
   */
  mode: ThemeMode;
  hasStoredCookie: boolean;
};

export function normalizeThemeMode(
  value: string | null | undefined,
): ThemeMode | undefined {
  return value === "light" || value === "dark" ? value : undefined;
}

export function normalizeThemePreference(
  value: string | null | undefined,
): ThemePreference | undefined {
  if (value === "system") return "system";
  return normalizeThemeMode(value);
}

export function createInitialThemeSettings(input: {
  mode?: string | null;
  hasStoredCookie?: boolean;
}): InitialThemeSettings {
  const preference = normalizeThemePreference(input.mode) ?? "system";
  return {
    preference,
    mode: preference === "system" ? "dark" : preference,
    hasStoredCookie: input.hasStoredCookie === true,
  };
}
