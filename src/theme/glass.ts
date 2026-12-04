/** Tinted Liquid Glass: a color wash plus a short blur. Bars and sheet chrome only. */
export const TINTED_GLASS_BLUR = "blur(20px) saturate(1.5)";

export const tintedGlassSx = {
  backgroundColor: "glass",
  backgroundImage: "none",
  boxShadow: "none",
  backdropFilter: TINTED_GLASS_BLUR,
  WebkitBackdropFilter: TINTED_GLASS_BLUR,
} as const;
