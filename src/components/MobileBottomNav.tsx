"use client";

import DynamicFeedOutlinedIcon from "@mui/icons-material/DynamicFeedOutlined";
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

export function MobileBottomNav() {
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
        /**
         * Always fixed over the feed. The installed shell locks document
         * scroll, so this does not hit the iOS fixed-position drift bug.
         */
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: theme.zIndex.drawer,
        px: 2,
        pt: `${BOTTOM_NAV_FLOAT_GAP_PX}px`,
        pb: `calc(${CT_SAFE_BOTTOM} + ${BOTTOM_NAV_FLOAT_GAP_PX}px)`,
        boxSizing: "border-box",
        pointerEvents: "none",
        bgcolor: "transparent",
        /** Landscape moves nav to the right-edge rail. */
        [MOBILE_LANDSCAPE]: { display: "none" },
      }}
    >
      <BottomNavigation
        value={value}
        showLabels
        sx={{
          pointerEvents: "auto",
          /** Hug the three labels instead of stretching across the screen. */
          "&&": {
            width: "max-content",
            maxWidth: "calc(100% - 72px)",
            marginLeft: "auto",
            marginRight: "auto",
          },
          height: BOTTOM_NAV_HEIGHT_PX,
          px: 0.5,
          borderRadius: 999,
          bgcolor: "rgba(247, 247, 248, 0.78)",
          backdropFilter: "blur(18px) saturate(1.4)",
          WebkitBackdropFilter: "blur(18px) saturate(1.4)",
          border: (t) => `1px solid ${t.vars.palette.divider}`,
          boxShadow: "0 8px 24px rgba(0, 0, 0, 0.12)",
          ...theme.applyStyles("dark", {
            bgcolor: "rgba(44, 44, 46, 0.88)",
            boxShadow: "0 10px 28px rgba(0, 0, 0, 0.35)",
          }),
          /** Remove the synthetic tap delay so the first tap navigates immediately. */
          "& .MuiButtonBase-root": { touchAction: "manipulation" },
          "& .MuiBottomNavigationAction-root": {
            flex: "0 0 auto",
            minWidth: 76,
            maxWidth: "none",
            mx: 0.25,
            my: 0.5,
            px: 1.25,
            borderRadius: 999,
            color: "text.secondary",
          },
          "&& .MuiBottomNavigationAction-root.Mui-selected": {
            color: "#1C1C1E",
            bgcolor: "#D1D1D6",
            ...theme.applyStyles("dark", {
              color: "#F2F2F4",
              bgcolor: "#636366",
            }),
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
          label="For You"
          value="home"
          icon={<DynamicFeedOutlinedIcon />}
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
