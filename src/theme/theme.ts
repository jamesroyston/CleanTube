import type { Shadows } from "@mui/material/styles";
import { createTheme } from "@mui/material/styles";
import type {} from "@mui/material/themeCssVarsAugmentation";

import { BREAKPOINT_VALUES } from "@/theme/breakpoints";
import { darkColorScheme, lightColorScheme } from "@/theme/tokens";

type SsrMatchMedia = (query: string) => {
  matches: boolean;
  addEventListener?: () => void;
  removeEventListener?: () => void;
};

export type CreateAppThemeOptions = {
  /** SSR width/hint-aware matchMedia for `useMediaQuery` (MUI official pattern). */
  ssrMatchMedia?: SsrMatchMedia;
};

const fontFamily =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif';

const typographyScale = {
  fontFamily,
  h1: { fontSize: "2.125rem", fontWeight: 700, lineHeight: 1.15, letterSpacing: "-0.022em" },
  h2: { fontSize: "1.75rem", fontWeight: 700, lineHeight: 1.2, letterSpacing: "-0.02em" },
  h3: { fontSize: "1.375rem", fontWeight: 700, lineHeight: 1.25, letterSpacing: "-0.015em" },
  h4: { fontSize: "1.25rem", fontWeight: 600, lineHeight: 1.3, letterSpacing: "-0.012em" },
  h5: { fontSize: "1.0625rem", fontWeight: 600, lineHeight: 1.3, letterSpacing: "-0.01em" },
  h6: { fontSize: "1.0625rem", fontWeight: 600, lineHeight: 1.35, letterSpacing: "-0.01em" },
  subtitle1: { fontSize: "1rem", fontWeight: 400, lineHeight: 1.35 },
  subtitle2: { fontSize: "0.8125rem", fontWeight: 400, lineHeight: 1.35 },
  body1: { fontSize: "1.0625rem", fontWeight: 400, lineHeight: 1.35 },
  body2: { fontSize: "0.9375rem", fontWeight: 400, lineHeight: 1.4 },
  caption: { fontSize: "0.75rem", fontWeight: 400, lineHeight: 1.35 },
  overline: {
    fontSize: "0.8125rem",
    fontWeight: 400,
    lineHeight: 1.35,
    letterSpacing: "0em",
    textTransform: "none" as const,
  },
  button: {
    fontFamily,
    fontWeight: 600,
    fontSize: "1.0625rem",
    lineHeight: 1.3,
    letterSpacing: "-0.01em",
    textTransform: "none" as const,
  },
};

const flatShadows = Array.from({ length: 25 }, () => "none") as Shadows;

/**
 * Single MUI theme with CSS variables and light/dark color schemes.
 * Selector matches existing `html[data-theme="light|dark"]` SSR + PWA bootstrap.
 */
export function createAppTheme(options: CreateAppThemeOptions = {}) {
  const { ssrMatchMedia } = options;

  return createTheme({
    cssVariables: {
      colorSchemeSelector: '[data-theme="%s"]',
    },
    colorSchemes: {
      light: lightColorScheme,
      dark: darkColorScheme,
    },
    breakpoints: { values: BREAKPOINT_VALUES },
    shape: {
      borderRadius: 10,
    },
    typography: typographyScale,
    shadows: flatShadows,
    components: {
      ...(ssrMatchMedia
        ? {
            MuiUseMediaQuery: {
              defaultProps: { ssrMatchMedia },
            },
          }
        : {}),
      MuiCssBaseline: {
        styleOverrides: (theme) => ({
          html: {
            fontFamily,
            WebkitFontSmoothing: "antialiased",
            MozOsxFontSmoothing: "grayscale",
          },
          body: {
            fontFamily,
            backgroundColor: theme.vars.palette.background.default,
            color: theme.vars.palette.text.primary,
            scrollBehavior: "smooth",
          },
        }),
      },
      MuiButtonBase: {
        defaultProps: {
          disableRipple: true,
        },
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: {
            borderRadius: 12,
            paddingInline: 16,
            minHeight: 44,
            boxShadow: "none",
            "&:active": { opacity: 0.72 },
          },
          sizeSmall: {
            minHeight: 32,
            borderRadius: 10,
            paddingInline: 12,
            fontSize: "0.9375rem",
          },
          text: ({ theme }) => ({
            color: theme.vars.palette.text.primary,
          }),
          outlined: ({ theme }) => ({
            borderColor: "transparent",
            backgroundColor: theme.vars.palette.fill,
            color: theme.vars.palette.text.primary,
            "&:hover": {
              borderColor: "transparent",
              backgroundColor: theme.vars.palette.action.hover,
            },
          }),
        },
      },
      MuiTypography: {
        defaultProps: {
          color: "text.primary",
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            fontWeight: 500,
          },
          outlined: ({ theme }) => ({
            borderColor: theme.vars.palette.divider,
          }),
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: ({ theme }) => ({
            minHeight: 44,
            "&.Mui-selected": {
              backgroundColor: theme.vars.palette.action.selected,
            },
          }),
        },
      },
      MuiListItemIcon: {
        styleOverrides: {
          root: ({ theme }) => ({
            color: theme.vars.palette.text.secondary,
            minWidth: 40,
          }),
        },
      },
      MuiDivider: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderColor: theme.vars.palette.divider,
          }),
        },
      },
      MuiListSubheader: {
        styleOverrides: {
          root: ({ theme }) => ({
            fontSize: "0.8125rem",
            fontWeight: 400,
            lineHeight: 1.4,
            letterSpacing: 0,
            textTransform: "none",
            color: theme.vars.palette.text.secondary,
            backgroundColor: "transparent",
          }),
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            borderRadius: 10,
          },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          root: {
            width: 51,
            height: 31,
            padding: 0,
            overflow: "visible",
            "& .MuiSwitch-switchBase": {
              padding: 2,
              "&.Mui-checked": {
                transform: "translateX(20px)",
              },
            },
            "&.MuiSwitch-sizeSmall": {
              width: 51,
              height: 31,
              padding: 0,
              "& .MuiSwitch-thumb": {
                width: 27,
                height: 27,
              },
              "& .MuiSwitch-switchBase": {
                padding: 2,
                "&.Mui-checked": {
                  transform: "translateX(20px)",
                },
              },
            },
          },
          switchBase: ({ theme }) => ({
            padding: 2,
            color: "#FFFFFF",
            "&.Mui-checked": {
              transform: "translateX(20px)",
              color: "#FFFFFF",
              "& + .MuiSwitch-track": {
                backgroundColor: theme.vars.palette.success.main,
                opacity: 1,
              },
            },
          }),
          thumb: {
            width: 27,
            height: 27,
            backgroundColor: "#FFFFFF",
            boxShadow: "0 1px 3px rgba(0, 0, 0, 0.28)",
          },
          track: ({ theme }) => ({
            borderRadius: 16,
            opacity: 1,
            zIndex: 0,
            ...theme.applyStyles("light", {
              backgroundColor: "#D1D1D6",
            }),
            ...theme.applyStyles("dark", {
              backgroundColor: "#39393D",
            }),
          }),
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: ({ theme }) => ({
            "--AppBar-background": theme.vars.palette.glass,
            color: theme.vars.palette.text.primary,
            backgroundImage: "none",
            boxShadow: "none",
            borderBottom: `1px solid ${theme.vars.palette.divider}`,
            /**
             * Dark mode otherwise paints `background.paper` on the bar, which
             * leaves the status inset a different color from the header.
             */
            "&&": {
              backgroundColor: theme.vars.palette.glass,
              backgroundImage: "none",
            },
          }),
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: ({ theme }) => ({
            backgroundColor: theme.vars.palette.background.paper,
            color: theme.vars.palette.text.primary,
            backgroundImage: "none",
            boxShadow: "none",
            borderRight: `1px solid ${theme.vars.palette.divider}`,
          }),
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
            boxShadow: "none",
          },
          outlined: ({ theme }) => ({
            borderRadius: 12,
            borderColor: theme.vars.palette.divider,
            backgroundColor: theme.vars.palette.background.paper,
          }),
        },
      },
      MuiCard: {
        styleOverrides: {
          root: ({ theme }) => ({
            backgroundColor: theme.vars.palette.background.paper,
            border: `1px solid ${theme.vars.palette.divider}`,
            backgroundImage: "none",
            boxShadow: "none",
            borderRadius: 12,
          }),
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: ({ theme }) => ({
            backgroundColor: theme.vars.palette.background.paper,
            backgroundImage: "none",
            boxShadow: "none",
            borderRadius: 14,
          }),
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          root: ({ theme }) => ({
            position: "static",
            transform: "none",
            transition: "none",
            display: "block",
            maxWidth: "100%",
            marginBottom: 6,
            fontSize: "0.8125rem",
            lineHeight: 1.3,
            fontWeight: 400,
            color: theme.vars.palette.text.secondary,
            pointerEvents: "auto",
            "&.Mui-focused, &.MuiInputLabel-shrink, &.MuiInputLabel-outlined": {
              transform: "none",
              color: theme.vars.palette.text.secondary,
            },
            "&.Mui-error": {
              color: theme.vars.palette.error.main,
            },
          }),
        },
      },
      MuiFormHelperText: {
        styleOverrides: {
          root: {
            marginLeft: 2,
            marginRight: 2,
            marginTop: 6,
            fontSize: "0.75rem",
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderRadius: 10,
            backgroundColor: theme.vars.palette.fill,
            minHeight: 44,
            "& .MuiOutlinedInput-notchedOutline": {
              borderColor: "transparent",
              borderWidth: 0,
            },
            "&:hover .MuiOutlinedInput-notchedOutline": {
              borderColor: "transparent",
            },
            "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
              borderColor: "transparent",
              borderWidth: 0,
            },
            "&.Mui-focused": {
              outline: `2px solid ${theme.vars.palette.primary.main}`,
              outlineOffset: 1,
            },
            "&.Mui-error": {
              outline: `2px solid ${theme.vars.palette.error.main}`,
              outlineOffset: 1,
            },
            "& .MuiOutlinedInput-input": {
              fontSize: "1.0625rem",
              paddingTop: 12,
              paddingBottom: 12,
            },
            "& .MuiOutlinedInput-input::placeholder": {
              color: theme.vars.palette.text.secondary,
              opacity: 1,
            },
            "&.MuiInputBase-sizeSmall": {
              minHeight: 36,
              "& .MuiOutlinedInput-input": {
                fontSize: "1rem",
                paddingTop: 8,
                paddingBottom: 8,
              },
            },
          }),
          notchedOutline: {
            border: "none",
            "& legend": {
              display: "none",
            },
          },
        },
      },
      MuiSelect: {
        styleOverrides: {
          select: {
            minHeight: "unset",
          },
          icon: ({ theme }) => ({
            color: theme.vars.palette.text.secondary,
          }),
        },
      },
      MuiCheckbox: {
        defaultProps: {
          disableRipple: true,
          color: "primary",
        },
      },
      MuiTabs: {
        styleOverrides: {
          root: ({ theme }) => ({
            minHeight: 36,
            backgroundColor: theme.vars.palette.fill,
            borderRadius: 10,
            padding: 2,
          }),
          indicator: {
            display: "none",
          },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: ({ theme }) => ({
            minHeight: 32,
            borderRadius: 8,
            textTransform: "none",
            fontSize: "0.9375rem",
            fontWeight: 500,
            color: theme.vars.palette.text.primary,
            "&.Mui-selected": {
              backgroundColor: theme.vars.palette.background.paper,
              color: theme.vars.palette.text.primary,
              fontWeight: 600,
            },
          }),
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: ({ theme }) => ({
            borderRadius: 14,
            backgroundColor: theme.vars.palette.background.paper,
            backgroundImage: "none",
            boxShadow: "none",
            border: `1px solid ${theme.vars.palette.divider}`,
          }),
          list: {
            paddingTop: 4,
            paddingBottom: 4,
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: ({ theme }) => ({
            minHeight: 44,
            fontSize: "1.0625rem",
            "&.Mui-selected": {
              backgroundColor: theme.vars.palette.action.selected,
            },
          }),
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            alignItems: "center",
            fontSize: "0.9375rem",
          },
          outlined: ({ theme }) => ({
            borderColor: theme.vars.palette.divider,
            backgroundColor: theme.vars.palette.background.paper,
          }),
        },
      },
      MuiPaginationItem: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderRadius: 8,
            fontWeight: 500,
            "&.Mui-selected": {
              backgroundColor: theme.vars.palette.primary.main,
              color: theme.vars.palette.primary.contrastText,
            },
          }),
        },
      },
      MuiSnackbarContent: {
        styleOverrides: {
          root: {
            borderRadius: 14,
            backgroundImage: "none",
            backgroundColor: "#2C2B28",
            color: "#F6F4EF",
            "& .MuiSnackbarContent-message, & .MuiSnackbarContent-action": {
              color: "#F6F4EF",
            },
          },
        },
      },
      MuiButtonGroup: {
        styleOverrides: {
          root: ({ theme }) => ({
            backgroundColor: theme.vars.palette.fill,
            borderRadius: 10,
            padding: 2,
            "& .MuiButtonGroup-grouped": {
              border: 0,
              minHeight: 32,
            },
            "& .MuiButton-outlined": {
              backgroundColor: "transparent",
              borderColor: "transparent",
              color: theme.vars.palette.text.primary,
            },
            "& .MuiButton-contained": {
              borderRadius: 8,
              backgroundColor: theme.vars.palette.background.paper,
              color: theme.vars.palette.text.primary,
              "&:hover": {
                backgroundColor: theme.vars.palette.background.paper,
              },
            },
          }),
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: {
            height: 2,
            backgroundColor: "transparent",
          },
          bar: ({ theme }) => ({
            backgroundColor: theme.vars.palette.text.primary,
          }),
          /** Default `color="primary"` paints this more specifically than `bar`. */
          barColorPrimary: ({ theme }) => ({
            backgroundColor: theme.vars.palette.text.primary,
          }),
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: ({ theme }) => ({
            borderRadius: 8,
            backgroundColor: theme.vars.palette.background.paper,
            color: theme.vars.palette.text.primary,
            border: `1px solid ${theme.vars.palette.divider}`,
            boxShadow: "none",
            fontSize: "0.8125rem",
            fontWeight: 500,
            padding: "6px 10px",
          }),
        },
      },
      MuiSkeleton: {
        defaultProps: {
          /** A page of pulsing or waving blocks reads as one full-screen sweep. */
          animation: false,
        },
        styleOverrides: {
          root: ({ theme }) => ({
            backgroundColor: theme.vars.palette.fill,
            animation: "none",
            "&::before, &::after": {
              animation: "none",
              content: "none",
            },
          }),
          rectangular: {
            borderRadius: 12,
          },
          rounded: {
            borderRadius: 10,
          },
        },
      },
      MuiBottomNavigationAction: {
        styleOverrides: {
          root: ({ theme }) => ({
            minWidth: 64,
            color: theme.vars.palette.text.secondary,
            "&.Mui-selected": {
              color: theme.vars.palette.text.primary,
            },
          }),
          label: {
            fontSize: "0.625rem",
            fontWeight: 500,
            "&.Mui-selected": {
              fontSize: "0.625rem",
            },
          },
        },
      },
    },
  });
}
