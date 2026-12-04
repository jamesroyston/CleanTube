"use client";

import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { tintedGlassSx } from "@/theme/glass";
import { resolveWatchBackTarget } from "@/hooks/useWatchBackTarget";
import { useCompactViewport } from "@/hooks/useCompactViewport";
import { shouldReplaceWatchBackNavigation } from "@/lib/appShellNavigation";
import { MOBILE_LANDSCAPE, MOBILE_LANDSCAPE_QUERY } from "@/lib/mobileLandscape";
import { stopActiveWatchPlayer } from "@/lib/watchPlayerLifecycle";

const SHEET_EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

function subscribeNoop() {
  return () => {};
}

/** Server and the hydration render stay in the page tree. The next render portals. */
function watchSheetPortalTarget(): HTMLElement | null {
  return document.body;
}

/**
 * Portrait phone watch presentation. The route still replaces the feed, so the
 * previous page is not kept mounted. The dim layer is a flat scrim.
 * Landscape drops the wrapper visually (`display: contents`) so the pinned
 * player and rail keep their existing layout without remounting the iframe.
 */
export function WatchSheetFrame({ children }: { children: React.ReactNode }) {
  const compact = useCompactViewport();
  if (!compact) return children;
  return <WatchSheet>{children}</WatchSheet>;
}

function WatchSheet({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement>(null);
  const portalTarget = useSyncExternalStore(
    subscribeNoop,
    watchSheetPortalTarget,
    () => null,
  );
  const dragRef = useRef({
    active: false,
    originY: 0,
    lastY: 0,
    lastT: 0,
    velocity: 0,
    moved: false,
  });
  const closingRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_LANDSCAPE_QUERY);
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
      if (!header) return;
      if (mq.matches) header.removeAttribute("inert");
      else header.setAttribute("inert", "");
    };
    syncChrome();
    mq.addEventListener("change", syncChrome);
    return () => {
      header?.removeAttribute("inert");
      mq.removeEventListener("change", syncChrome);
    };
  }, []);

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
    panel.style.transition = `transform 0.35s ${SHEET_EASE}`;
    panel.style.transform = "translate3d(0, 0, 0)";
    panel.addEventListener("transitionend", clearPanelTransform, { once: true });
  }

  const sheet = (
    <Box
      data-watch-sheet
      sx={{
        position: "fixed",
        inset: 0,
        zIndex: (t) => t.zIndex.modal,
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
          [MOBILE_LANDSCAPE]: { display: "none" },
        }}
      />
      <Box
        ref={panelRef}
        sx={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          top: 10,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
          bgcolor: "background.default",
          animation: `ct-sheet-in 0.42s ${SHEET_EASE}`,
          "@keyframes ct-sheet-in": {
            from: { transform: "translate3d(0, 100%, 0)" },
            to: { transform: "translate3d(0, 0, 0)" },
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
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          sx={{
            ...tintedGlassSx,
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
            pt: "max(10px, env(safe-area-inset-top, 0px))",
            pb: 1.25,
            touchAction: "none",
            [MOBILE_LANDSCAPE]: { display: "none" },
          }}
        >
          <IconButton
            aria-label="Close"
            onClick={() => {
              if (dragRef.current.moved) {
                dragRef.current.moved = false;
                return;
              }
              dismiss();
            }}
            sx={{
              position: "absolute",
              left: 4,
              bottom: 2,
              color: "primary.main",
            }}
          >
            <KeyboardArrowDownIcon />
          </IconButton>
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
        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            WebkitOverflowScrolling: "touch",
            overscrollBehavior: "contain",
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

  if (!portalTarget) return sheet;
  return createPortal(sheet, portalTarget);
}
