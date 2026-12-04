"use client";

import Button from "@mui/material/Button";
import Snackbar from "@mui/material/Snackbar";
import { usePathname, useRouter } from "next/navigation";

import {
  BOTTOM_NAV_FLOAT_GAP_PX,
  BOTTOM_NAV_HEIGHT_PX,
} from "@/lib/compactLayout";
import { useEffect, useLayoutEffect, useState } from "react";

import { useSearchOverlay } from "@/context/SearchOverlayContext";
import { isStandalonePwa } from "@/lib/pwaPlatform";
import {
  claimColdLaunch,
  clearActiveWatch,
  isAtDocumentEntryUrl,
  readActiveWatch,
  WATCH_RESTORE_MAX_AGE_MS,
  type ActiveWatchMarker,
} from "@/lib/watchRestore";

/**
 * A closed PWA reopens on For You. If it was last left on a video, ask before
 * jumping back. A backgrounded app that stays alive never reloads, so this
 * does not run. A browser tab left on `/watch` stays there on its own.
 */
export function ResumeLastVideoToast() {
  const router = useRouter();
  const pathname = usePathname();
  const { searchOverlayOpen } = useSearchOverlay();
  const [marker, setMarker] = useState<ActiveWatchMarker | null>(null);

  useLayoutEffect(() => {
    if (!claimColdLaunch()) return;

    const { pathname, search } = window.location;
    if (pathname.startsWith("/watch/")) return;

    const saved = readActiveWatch();
    if (!saved) return;

    const age = Date.now() - saved.savedAt;
    const atPlainHome =
      pathname === "/" && !new URLSearchParams(search).get("q")?.trim();
    const fresh = age >= 0 && age < WATCH_RESTORE_MAX_AGE_MS;
    if (atPlainHome && isAtDocumentEntryUrl() && isStandalonePwa() && fresh) {
      setMarker(saved);
      return;
    }

    clearActiveWatch();
  }, []);

  useEffect(() => {
    if (!marker || pathname === "/") return;
    setMarker(null);
    clearActiveWatch();
  }, [marker, pathname]);

  useEffect(() => {
    if (!marker || !searchOverlayOpen) return;
    setMarker(null);
    clearActiveWatch();
  }, [marker, searchOverlayOpen]);

  function hideToast() {
    setMarker(null);
  }

  function dismiss() {
    setMarker(null);
    clearActiveWatch();
  }

  function resume() {
    const href = marker?.href;
    setMarker(null);
    clearActiveWatch();
    if (href) router.push(href);
  }

  const title = marker?.title?.trim();
  const message = title ? `Resume “${title}”?` : "Resume the last video?";

  return (
    <Snackbar
      open={marker != null}
      autoHideDuration={10000}
      onClose={(_, reason) => {
        if (reason === "clickaway") return;
        if (reason === "timeout") {
          hideToast();
          return;
        }
        dismiss();
      }}
      message={message}
      anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      action={
        <Button size="small" onClick={resume} sx={{ color: "inherit" }}>
          Resume
        </Button>
      }
      sx={{
        bottom: {
          xs: `calc(${BOTTOM_NAV_HEIGHT_PX + BOTTOM_NAV_FLOAT_GAP_PX + 16}px + env(safe-area-inset-bottom, 0px))`,
          sm: 24,
        },
      }}
    />
  );
}
