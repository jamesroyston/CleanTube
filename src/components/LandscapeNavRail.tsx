"use client";

import AccountCircleOutlinedIcon from "@mui/icons-material/AccountCircleOutlined";
import SearchIcon from "@mui/icons-material/Search";
import SubscriptionsOutlinedIcon from "@mui/icons-material/SubscriptionsOutlined";
import VideoLibraryOutlinedIcon from "@mui/icons-material/VideoLibraryOutlined";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { BuildStampDebug } from "@/components/BuildStampDebug";
import { CleanTubeLogo } from "@/components/CleanTubeLogo";
import { WatchHeaderBackButton } from "@/components/WatchHeaderBackButton";
import { useSearchOverlay } from "@/context/SearchOverlayContext";
import { useWatchBackTarget } from "@/hooks/useWatchBackTarget";
import {
  navigateAppPath,
  shouldReplaceAppNavigation,
} from "@/lib/appShellNavigation";
import {
  CT_SAFE_BOTTOM,
  CT_SAFE_TOP,
  LANDSCAPE_RAIL_CONTENT,
  MOBILE_LANDSCAPE,
} from "@/lib/mobileLandscape";
import { bottomNavValueFromPathname } from "@/lib/mobileNavRoutes";
import { stopActiveWatchPlayer } from "@/lib/watchPlayerLifecycle";

const RAIL_BUTTON_SX = {
  width: 48,
  height: 48,
  flexShrink: 0,
  color: "text.secondary",
  /** Remove the synthetic tap delay so the first tap navigates immediately. */
  touchAction: "manipulation",
} as const;

const RAIL_BUTTON_ACTIVE_SX = {
  ...RAIL_BUTTON_SX,
  color: "text.primary",
  bgcolor: "fill",
  "&:hover": { bgcolor: "fill" },
} as const;

/**
 * Phone landscape nav: icon-only rail pinned to the right edge, replacing the app
 * bar and bottom nav. Always mounted in the touch shell and revealed by media
 * query so rotation never waits on React.
 */
export function LandscapeNavRail() {
  const pathname = usePathname();
  const router = useRouter();
  const { openSearchOverlay } = useSearchOverlay();
  const watchBack = useWatchBackTarget();
  const active = bottomNavValueFromPathname(pathname);
  if (pathname.startsWith("/shorts/")) return null;

  return (
    <Box
      component="nav"
      aria-label="Landscape navigation"
      data-landscape-rail
      sx={{
        display: "none",
        [MOBILE_LANDSCAPE]: {
          display: "flex",
          position: "fixed",
          top: 0,
          right: 0,
          bottom: 0,
          /** 56px icon column; watch CSS stretches the rail to the screen edge. */
          width: LANDSCAPE_RAIL_CONTENT,
          pt: `max(16px, ${CT_SAFE_TOP})`,
          pb: `max(16px, ${CT_SAFE_BOTTOM})`,
          boxSizing: "border-box",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: 0.375,
          bgcolor: "background.paper",
          borderLeft: (t) => `1px solid ${t.palette.divider}`,
          zIndex: (t) => t.zIndex.drawer + 2,
          overflowY: "auto",
          overscrollBehavior: "contain",
          /** Stamp sits at the bottom of this column. */
          justifyContent: "flex-start",
        },
      }}
    >
      <Box
        sx={{
          width: LANDSCAPE_RAIL_CONTENT,
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 0.375,
        }}
      >
        {watchBack ? (
          /** Back button carries a toolbar `edge="start"` margin; center it in the rail. */
          <Box
            sx={{
              display: "flex",
              "& .MuiIconButton-root": { ml: 0, mr: 0 },
            }}
          >
            <WatchHeaderBackButton target={watchBack} />
          </Box>
        ) : null}

        <Tooltip title="For You" placement="left">
          <IconButton
            component={Link}
            href="/"
            replace={shouldReplaceAppNavigation(pathname, "/")}
            prefetch
            scroll={false}
            aria-label="For You"
            aria-current={active === "home" ? "page" : undefined}
            onClick={() => stopActiveWatchPlayer()}
            sx={active === "home" ? RAIL_BUTTON_ACTIVE_SX : RAIL_BUTTON_SX}
          >
            <CleanTubeLogo size={28} />
          </IconButton>
        </Tooltip>

        <Tooltip title="Subscriptions" placement="left">
          <IconButton
            aria-label="Subscriptions"
            aria-current={active === "subscriptions" ? "page" : undefined}
            onClick={() => {
              stopActiveWatchPlayer();
              navigateAppPath(router, "/subscriptions", pathname);
            }}
            sx={active === "subscriptions" ? RAIL_BUTTON_ACTIVE_SX : RAIL_BUTTON_SX}
          >
            <SubscriptionsOutlinedIcon />
          </IconButton>
        </Tooltip>

        <Tooltip title="Library" placement="left">
          <IconButton
            aria-label="Library"
            aria-current={active === "library" ? "page" : undefined}
            onClick={() => {
              stopActiveWatchPlayer();
              navigateAppPath(router, "/library", pathname);
            }}
            sx={active === "library" ? RAIL_BUTTON_ACTIVE_SX : RAIL_BUTTON_SX}
          >
            <VideoLibraryOutlinedIcon />
          </IconButton>
        </Tooltip>

        <Tooltip title="Search" placement="left">
          <IconButton
            aria-label="Search"
            aria-haspopup="dialog"
            onClick={() => openSearchOverlay()}
            sx={RAIL_BUTTON_SX}
          >
            <SearchIcon />
          </IconButton>
        </Tooltip>

        <Tooltip title="Account" placement="left">
          <IconButton
            aria-label="Account"
            aria-current={active === "account" ? "page" : undefined}
            onClick={() => {
              if (pathname.startsWith("/auth")) return;
              stopActiveWatchPlayer();
              navigateAppPath(router, "/account", pathname);
            }}
            sx={active === "account" ? RAIL_BUTTON_ACTIVE_SX : RAIL_BUTTON_SX}
          >
            <AccountCircleOutlinedIcon />
          </IconButton>
        </Tooltip>
      </Box>
      <BuildStampDebug />
    </Box>
  );
}
