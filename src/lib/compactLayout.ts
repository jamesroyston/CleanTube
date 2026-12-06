/** Height of the floating bottom-nav pill (excludes the gaps above and below it). */
export const BOTTOM_NAV_HEIGHT_PX = 62;

/** Space between the feed and the top of the pill. */
export const BOTTOM_NAV_FLOAT_GAP_PX = 8;

/**
 * How far the pill sits above the screen edge.
 *
 * A home-indicator inset is 34px, which leaves the pill in the empty band
 * above the indicator. Native bars sit just clear of the indicator, about
 * 18px up. Phones with no home indicator keep a small 8px gap.
 */
export const BOTTOM_NAV_BOTTOM_INSET =
  "max(8px, calc(env(safe-area-inset-bottom, 0px) - 16px))";

/**
 * Set on `<html>` while the installed app shell owns its own scroller, so
 * `globals.css` can stop the document from scrolling behind it.
 */
export const APP_SHELL_SCROLL_ATTR = "data-app-shell-scroll";
