import "@mui/material/themeCssVarsAugmentation";

declare module "@mui/material/styles" {
  interface Palette {
    overlay: string;
    scrim: string;
    /** Solid field fill (search, inputs). */
    fill: string;
    /** Tinted bar material. Pair with backdrop-filter; the color is already opaque enough to read. */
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
