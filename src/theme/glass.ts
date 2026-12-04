/**
 * Bar fill. Opaque on purpose: iOS 26/27 draws its own blur over the top of a
 * standalone PWA, and a translucent `backdrop-filter` bar stacks a second haze
 * on that system blur. A solid bar that fills the safe area is what clears it.
 */
export const tintedGlassSx = {
  backgroundColor: "glass",
  backgroundImage: "none",
  boxShadow: "none",
} as const;
