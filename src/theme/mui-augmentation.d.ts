import "@mui/material/themeCssVarsAugmentation";

declare module "@mui/material/styles" {
  interface Palette {
    overlay: string;
    scrim: string;
    /** Solid field fill (search, inputs). */
    fill: string;
    /** Opaque bar fill. Solid so iOS does not stack its PWA status blur on a translucent bar. */
    glass: string;
  }
  interface PaletteOptions {
    overlay?: string;
    scrim?: string;
    fill?: string;
    glass?: string;
  }
}

export {};
