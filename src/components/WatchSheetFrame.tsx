"use client";

import AccountCircleOutlinedIcon from "@mui/icons-material/AccountCircleOutlined";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { useAccountSheet } from "@/components/AccountSheet";
import { resolveWatchBackTarget } from "@/hooks/useWatchBackTarget";
import { useCompactViewport } from "@/hooks/useCompactViewport";
import { shouldReplaceWatchBackNavigation } from "@/lib/appShellNavigation";
import {
  CT_SAFE_TOP,
  MOBILE_LANDSCAPE,
  MOBILE_LANDSCAPE_QUERY,
} from "@/lib/mobileLandscape";
import { stopActiveWatchPlayer } from "@/lib/watchPlayerLifecycle";

const SHEET_EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

/**
 * Paths that already played the portrait entrance. Survives a remount when
 * fullscreen gives the page back, and is dropped once the route actually changes.
 */
const sheetEnteredPaths = new Set<string>();

function watchPath(): string {
  return typeof window === "undefined" ? "" : window.location.pathname;
}

/**
 * Portrait phone watch presentation. The route still replaces the feed, so the
 * previous page is not kept mounted. The dim layer is a flat scrim.
 * Landscape drops the wrapper visually (`display: contents`) so the pinned
 * player and rail keep their existing layout without remounting the iframe.
 */
export function WatchSheetFrame({ children }: { children: React.ReactNode }) {
  const compact = useCompactViewport();
  /**
   * Always the same parent. Swapping `children` in and out of the sheet when
   * the window crosses the phone width remounts the player and starts a
   * paused video.
   */
  return <WatchSheet active={compact}>{children}</WatchSheet>;
}

function WatchSheet({
  active,
  children,
}: {
  active: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { openAccountSheet } = useAccountSheet();
  const panelRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef(watchPath());
  const shownRef = useRef(false);
  const playedEntranceRef = useRef(false);
  /**
   * The entrance is not left on the element. Landscape fullscreen sets
   * `animation: none`, and coming back to portrait would start the slide again.
   */
  const [entrance, setEntrance] = useState(
    () => active && !sheetEnteredPaths.has(watchPath()),
  );

  const finishEntrance = () => {
    playedEntranceRef.current = true;
    if (pathRef.current) sheetEnteredPaths.add(pathRef.current);
    setEntrance(false);
  };

  useEffect(() => {
    const path = pathRef.current;
    return () => {
      window.setTimeout(() => {
        if (window.location.pathname !== path) sheetEnteredPaths.delete(path);
      }, 0);
    };
  }, []);

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_LANDSCAPE_QUERY);
    const sync = () => {
      const portraitSheet = active && !mq.matches;
      if (portraitSheet && !sheetEnteredPaths.has(pathRef.current)) {
        shownRef.current = true;
        setEntrance(true);
        return;
      }
      if (!portraitSheet && shownRef.current) finishEntrance();
      else setEntrance(false);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [active]);

  useEffect(() => {
    const lock = () => {
      if (!shownRef.current) return;
      finishEntrance();
    };
    const onFullscreen = () => {
      lock();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") lock();
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("webkitfullscreenchange", onFullscreen);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("webkitfullscreenchange", onFullscreen);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  const dragRef = useRef({
    active: false,
    originY: 0,
    lastY: 0,
    lastT: 0,
    velocity: 0,
    moved: false,
  });
  const closingRef = useRef(false);

  /**
   * The same watch route stays mounted in a hidden Activity after dismiss, and
   * the next open of that video shows this DOM again. A swipe leaves the panel
   * at `translate3d(0, 100%, 0)`, and `closingRef` stays locked, so the reopen
   * is a blank sheet that cannot be closed. Reset both before paint.
   */
  useLayoutEffect(() => {
    closingRef.current = false;
    dragRef.current.active = false;
    const panel = panelRef.current;
    if (panel && (panel.style.transform || panel.style.transition)) {
      panel.style.transition = "";
      panel.style.transform = "";
    }
    // Leaving deletes the path so a new visit can slide in. This preserved
    // instance already did, and should come back at rest instead of off screen.
    if (playedEntranceRef.current && pathRef.current) {
      sheetEnteredPaths.add(pathRef.current);
    }
  }, [active]);

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_LANDSCAPE_QUERY);
    const root = document.documentElement;
    const header = document.querySelector("[data-browse-header]");
    const clearTransform = () => {
      if (!mq.matches) return;
      const panel = panelRef.current;
      if (!panel) return;
      panel.style.transform = "";
      panel.style.transition = "";
    };
    const syncChrome = () => {
      clearTransform();
      if (!active || mq.matches) {
        root.removeAttribute("data-watch-sheet");
        header?.removeAttribute("inert");
      } else {
        root.setAttribute("data-watch-sheet", "1");
        header?.setAttribute("inert", "");
      }
    };
    syncChrome();
    mq.addEventListener("change", syncChrome);
    return () => {
      root.removeAttribute("data-watch-sheet");
      header?.removeAttribute("inert");
      mq.removeEventListener("change", syncChrome);
    };
  }, [active]);

  function dismiss() {
    if (closingRef.current) return;
    closingRef.current = true;
    stopActiveWatchPlayer();
    const href = resolveWatchBackTarget()?.href ?? "/";
    const navigate = shouldReplaceWatchBackNavigation()
      ? router.replace
      : router.push;
    navigate(href, { scroll: false });
  }

  function clearPanelTransform() {
    const panel = panelRef.current;
    if (!panel) return;
    panel.style.transition = "";
    panel.style.transform = "";
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || closingRef.current) return;
    const panel = panelRef.current;
    if (!panel) return;
    dragRef.current = {
      active: true,
      originY: event.clientY,
      lastY: event.clientY,
      lastT: performance.now(),
      velocity: 0,
      moved: false,
    };
    panel.style.transition = "none";
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag.active) return;
    const dy = Math.max(0, event.clientY - drag.originY);
    const now = performance.now();
    drag.velocity = (event.clientY - drag.lastY) / Math.max(16, now - drag.lastT);
    drag.lastY = event.clientY;
    drag.lastT = now;
    if (dy > 8) drag.moved = true;
    const panel = panelRef.current;
    if (panel) panel.style.transform = `translate3d(0, ${dy}px, 0)`;
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag.active) return;
    drag.active = false;
    const dy = Math.max(0, event.clientY - drag.originY);
    const panel = panelRef.current;
    if (!panel) return;
    if (dy > 120 || (dy > 48 && drag.velocity > 0.65)) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        dismiss();
        return;
      }
      panel.style.transition = `transform 0.28s ${SHEET_EASE}`;
      panel.style.transform = "translate3d(0, 100%, 0)";
      window.setTimeout(dismiss, 240);
      return;
    }
    /** A tap on the handle, not only on the 5px pill, closes the sheet. */
    if (!drag.moved) {
      dismiss();
      return;
    }
    panel.style.transition = `transform 0.35s ${SHEET_EASE}`;
    panel.style.transform = "translate3d(0, 0, 0)";
    panel.addEventListener("transitionend", clearPanelTransform, { once: true });
  }

  const sheet = (
    <Box
      data-watch-sheet
      sx={{
        ...(active
          ? {
              position: "fixed",
              inset: 0,
              zIndex: (t) => t.zIndex.modal,
            }
          : { display: "contents" }),
        [MOBILE_LANDSCAPE]: {
          position: "static",
          display: "contents",
          zIndex: "auto",
        },
      }}
    >
      <Box
        aria-hidden
        onClick={dismiss}
        sx={{
          position: "absolute",
          inset: 0,
          bgcolor: "rgba(0, 0, 0, 0.4)",
          ...(!active ? { display: "none" } : null),
          [MOBILE_LANDSCAPE]: { display: "none" },
        }}
      />
      <Box
        ref={panelRef}
        onAnimationEnd={(event) => {
          if (event.target !== event.currentTarget) return;
          finishEntrance();
        }}
        sx={{
          ...(active
            ? {
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                /**
                 * Keep the status-bar / Dynamic Island area behind the panel.
                 * Putting this inset inside the handle made a standalone PWA
                 * look like a full page with an unusually tall header.
                 */
                top: CT_SAFE_TOP,
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                borderTopLeftRadius: 16,
                borderTopRightRadius: 16,
                bgcolor: "background.paper",
                boxShadow: "0 -8px 32px rgba(0, 0, 0, 0.28)",
              }
            : { display: "contents" }),
          animation: entrance ? `ct-sheet-in 0.42s ${SHEET_EASE}` : "none",
          "@keyframes ct-sheet-in": {
            from: { top: "100%" },
            to: { top: CT_SAFE_TOP },
          },
          "@media (prefers-reduced-motion: reduce)": {
            animation: "none",
          },
          [MOBILE_LANDSCAPE]: {
            position: "static",
            display: "contents",
            animation: "none",
            overflow: "visible",
            borderRadius: 0,
          },
        }}
      >
        <Box
          sx={{
            /**
             * Above the scrolling player. An oversized YouTube iframe is
             * composited on top of later siblings and swallows taps on the pill.
             */
            position: "relative",
            zIndex: 5,
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            bgcolor: "background.paper",
            pb: 1,
            px: 0.5,
            minHeight: 44,
            ...(!active ? { display: "none" } : null),
            [MOBILE_LANDSCAPE]: { display: "none" },
          }}
        >
          <Box sx={{ width: 44, flexShrink: 0 }} />
          <Box
            role="button"
            tabIndex={0}
            aria-label="Close"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                dismiss();
              }
            }}
            sx={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              alignSelf: "stretch",
              minHeight: 44,
              touchAction: "none",
              border: 0,
              color: "inherit",
              cursor: "pointer",
              bgcolor: "transparent",
            }}
          >
            <Box
              aria-hidden
              sx={{
                width: 36,
                height: 5,
                borderRadius: 999,
                bgcolor: "text.disabled",
              }}
            />
          </Box>
          <IconButton
            aria-label="Account and settings"
            aria-haspopup="dialog"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => openAccountSheet()}
            sx={{ width: 44, height: 44, flexShrink: 0 }}
          >
            <AccountCircleOutlinedIcon />
          </IconButton>
        </Box>
        <Box
          sx={{
            position: "relative",
            zIndex: 0,
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            WebkitOverflowScrolling: "touch",
            overscrollBehavior: "contain",
            ...(!active ? { display: "contents", overflow: "visible" } : null),
            [MOBILE_LANDSCAPE]: {
              display: "contents",
              overflow: "visible",
            },
          }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  );

  return sheet;
}
