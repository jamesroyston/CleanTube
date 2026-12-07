"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import {
  isAppShellExperience,
  shouldReplaceAppNavigation,
} from "@/lib/appShellNavigation";
import { stopActiveWatchPlayer } from "@/lib/watchPlayerLifecycle";

function fullPath(pathname: string, search: string): string {
  return search ? `${pathname}?${search}` : pathname;
}

/**
 * Drop session-history entries ahead of the current one after leaving watch via
 * swipe-back / hardware back, so swipe-forward cannot reopen the video.
 */
function truncateForwardHistory(): void {
  const url =
    window.location.pathname + window.location.search + window.location.hash;
  window.history.pushState(window.history.state, "", url);
}

const HISTORY_INDEX_KEY = "__ctIdx";

let historyCursor = 0;
let historyPatched = false;

function readHistoryIndex(state: unknown): number | null {
  if (!state || typeof state !== "object") return null;
  const value = (state as Record<string, unknown>)[HISTORY_INDEX_KEY];
  return typeof value === "number" ? value : null;
}

function stampHistoryState(state: unknown, index: number): unknown {
  if (state && typeof state === "object") {
    return { ...(state as Record<string, unknown>), [HISTORY_INDEX_KEY]: index };
  }
  return { [HISTORY_INDEX_KEY]: index };
}

/**
 * iOS enables swipe-back and swipe-forward as one gesture. Stamp each history
 * entry so a forward swipe can be undone, while a back swipe (lower index)
 * is left alone.
 */
function installNoForwardHistory(): void {
  if (historyPatched) return;
  historyPatched = true;

  const push = history.pushState.bind(history);
  const replace = history.replaceState.bind(history);

  history.pushState = (state: unknown, title: string, url?: string | URL | null) => {
    historyCursor += 1;
    push(stampHistoryState(state, historyCursor), title, url);
  };
  history.replaceState = (state: unknown, title: string, url?: string | URL | null) => {
    replace(stampHistoryState(state, historyCursor), title, url);
  };

  const existing = readHistoryIndex(history.state);
  historyCursor = existing ?? 0;
  replace(stampHistoryState(history.state, historyCursor), "");

  window.addEventListener("popstate", () => {
    const index = readHistoryIndex(history.state);
    if (index == null) return;
    if (index > historyCursor) {
      historyCursor = index;
      history.back();
      return;
    }
    historyCursor = index;
  });
}

/** Right-edge swipe is forward. Block that gesture; the left edge stays back. */
function installNoForwardEdgeSwipe(): () => void {
  const edgePx = 28;
  let armed = false;
  let startX = 0;
  let startY = 0;

  const onStart = (event: TouchEvent) => {
    if (event.touches.length !== 1) {
      armed = false;
      return;
    }
    const touch = event.touches[0];
    armed = touch.clientX >= window.innerWidth - edgePx;
    startX = touch.clientX;
    startY = touch.clientY;
  };

  const onMove = (event: TouchEvent) => {
    if (!armed || event.touches.length !== 1) return;
    const touch = event.touches[0];
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    if (dx < -12 && Math.abs(dx) > Math.abs(dy) && event.cancelable) {
      event.preventDefault();
    }
  };

  const onEnd = () => {
    armed = false;
  };

  document.addEventListener("touchstart", onStart, { capture: true, passive: true });
  document.addEventListener("touchmove", onMove, { capture: true, passive: false });
  document.addEventListener("touchend", onEnd, { capture: true });
  document.addEventListener("touchcancel", onEnd, { capture: true });
  return () => {
    document.removeEventListener("touchstart", onStart, { capture: true });
    document.removeEventListener("touchmove", onMove, { capture: true });
    document.removeEventListener("touchend", onEnd, { capture: true });
    document.removeEventListener("touchcancel", onEnd, { capture: true });
  };
}

/**
 * PWA / native shell: force replace for root navigations that would otherwise
 * push (e.g. logo, account menu, error CTAs), so main pages never sit on a
 * watch entry in the history stack. Also truncates forward history after
 * swipe-back from `/watch/*`.
 */
export function AppShellNavigationPolicy() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const pathRef = useRef(fullPath(pathname, search));

  useEffect(() => {
    pathRef.current = fullPath(pathname, search);
  }, [pathname, search]);

  useEffect(() => {
    if (!isAppShellExperience()) return;

    installNoForwardHistory();
    const removeEdgeSwipe = installNoForwardEdgeSwipe();

    const onPopState = () => {
      const previous = pathRef.current;
      const next = fullPath(
        window.location.pathname,
        window.location.search.replace(/^\?/, ""),
      );
      const leftWatch = previous.startsWith("/watch/");
      const landedOutsideWatch = !window.location.pathname.startsWith("/watch/");
      pathRef.current = next;

      if (leftWatch && landedOutsideWatch) {
        truncateForwardHistory();
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      removeEdgeSwipe();
    };
  }, []);

  useEffect(() => {
    if (!isAppShellExperience()) return;

    const onClickCapture = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "" && anchor.target !== "_self") {
        return;
      }

      const hrefAttr = anchor.getAttribute("href");
      if (!hrefAttr || hrefAttr.startsWith("#")) return;

      let url: URL;
      try {
        url = new URL(hrefAttr, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;

      const next = `${url.pathname}${url.search}`;
      if (!shouldReplaceAppNavigation(pathname, next)) return;

      event.preventDefault();
      event.stopPropagation();
      if (pathname.startsWith("/watch/")) {
        stopActiveWatchPlayer();
      }
      router.replace(next);
    };

    document.addEventListener("click", onClickCapture, true);
    return () => document.removeEventListener("click", onClickCapture, true);
  }, [pathname, router]);

  return null;
}
