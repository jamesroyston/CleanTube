"use client";

import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import SubscriptionsOutlinedIcon from "@mui/icons-material/SubscriptionsOutlined";
import VideoLibraryOutlinedIcon from "@mui/icons-material/VideoLibraryOutlined";
import BottomNavigation from "@mui/material/BottomNavigation";
import BottomNavigationAction from "@mui/material/BottomNavigationAction";
import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { useSearchOverlay } from "@/context/SearchOverlayContext";
import { useCompactViewport } from "@/hooks/useCompactViewport";
import { navigateAppPath } from "@/lib/appShellNavigation";
import {
  BOTTOM_NAV_FLOAT_GAP_PX,
  BOTTOM_NAV_HEIGHT_PX,
} from "@/lib/compactLayout";
import { CT_SAFE_BOTTOM, MOBILE_LANDSCAPE } from "@/lib/mobileLandscape";
import { bottomNavValueFromPathname } from "@/lib/mobileNavRoutes";
import { stopActiveWatchPlayer } from "@/lib/watchPlayerLifecycle";

const PREFETCH_ROUTES = ["/", "/subscriptions", "/library", "/history", "/watch-later"] as const;

type MobileBottomNavProps = {
  /**
   * In an installed app shell the bar is the last row of a viewport-sized flex
   * column rather than a fixed overlay, so iOS can never drift it up the page.
   */
  inFlow?: boolean;
};

export function MobileBottomNav({ inFlow = false }: MobileBottomNavProps) {
  const theme = useTheme();
  const compact = useCompactViewport();
  const pathname = usePathname();
  const router = useRouter();
  const { searchOverlayOpen } = useSearchOverlay();
  const value = bottomNavValueFromPathname(pathname);

  useEffect(() => {
    for (const href of PREFETCH_ROUTES) {
      void router.prefetch(href);
    }
  }, [router]);

  if (!compact || searchOverlayOpen || pathname.startsWith("/watch/")) return null;

  return (
    <Box
      component="nav"
      aria-label="Primary"
      data-mobile-chrome
      sx={{
        ...(inFlow
          ? { position: "static", flexShrink: 0 }
          : { position: "fixed", left: 0, right: 0, bottom: 0 }),
        zIndex: theme.zIndex.drawer,
        px: 2,
        pt: `${BOTTOM_NAV_FLOAT_GAP_PX}px`,
        pb: `calc(${CT_SAFE_BOTTOM} + ${BOTTOM_NAV_FLOAT_GAP_PX}px)`,
        boxSizing: "border-box",
        pointerEvents: "none",
        /** Landscape moves nav to the right-edge rail. */
        [MOBILE_LANDSCAPE]: { display: "none" },
      }}
    >
      <BottomNavigation
        value={value}
        showLabels
        sx={{
          pointerEvents: "auto",
          height: BOTTOM_NAV_HEIGHT_PX,
          px: 0.5,
          borderRadius: 999,
          bgcolor: "background.paper",
          border: (t) => `1px solid ${t.vars.palette.divider}`,
          boxShadow: "0 8px 24px rgba(0, 0, 0, 0.16)",
          ...theme.applyStyles("dark", {
            boxShadow: "0 10px 28px rgba(0, 0, 0, 0.4)",
          }),
          /** Remove the synthetic tap delay so the first tap navigates immediately. */
          "& .MuiButtonBase-root": { touchAction: "manipulation" },
          "& .MuiBottomNavigationAction-root": {
            minWidth: 0,
            maxWidth: "none",
            flex: 1,
            mx: 0.25,
            my: 0.5,
            px: 0.5,
            borderRadius: 999,
            color: "text.secondary",
            "&.Mui-selected": {
              color: "text.primary",
              bgcolor: "fill",
            },
          },
        }}
        onChange={(_, next) => {
          if (next === "home") {
            stopActiveWatchPlayer();
            navigateAppPath(router, "/", pathname);
            return;
          }
          if (next === "subscriptions") {
            stopActiveWatchPlayer();
            navigateAppPath(router, "/subscriptions", pathname);
            return;
          }
          if (next === "library") {
            stopActiveWatchPlayer();
            navigateAppPath(router, "/library", pathname);
          }
        }}
      >
        <BottomNavigationAction
          label="Home"
          value="home"
          icon={<HomeOutlinedIcon />}
        />
        <BottomNavigationAction
          label="Subscriptions"
          value="subscriptions"
          icon={<SubscriptionsOutlinedIcon />}
        />
        <BottomNavigationAction
          label="Library"
          value="library"
          icon={<VideoLibraryOutlinedIcon />}
        />
      </BottomNavigation>
    </Box>
  );
}
