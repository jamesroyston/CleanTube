/** Bottom nav tab value for a pathname, or false when no tab should stay selected. */
export function bottomNavValueFromPathname(pathname: string): string | false {
  if (pathname === "/" || pathname.startsWith("/channel/")) {
    return "home";
  }
  if (pathname === "/subscriptions") {
    return "subscriptions";
  }
  if (
    pathname === "/library" ||
    pathname.startsWith("/library/") ||
    pathname === "/history" ||
    pathname === "/watch-later"
  ) {
    return "library";
  }
  return false;
}
