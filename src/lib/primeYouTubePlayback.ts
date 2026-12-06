import { loadYouTubeIframeApi } from "@/lib/youtubeIframeApi";

const GESTURE_ATTR = "data-ct-gesture-play";

type PrimedPlayer = {
  videoId: string;
  element: HTMLElement;
  host: HTMLDivElement;
};

let primed: PrimedPlayer | null = null;
let discardTimer = 0;
let liteModule: Promise<unknown> | null = null;

function loadLiteModule(): Promise<unknown> {
  if (!liteModule) {
    liteModule = import("lite-youtube-embed/src/lite-yt-embed.js");
  }
  return liteModule;
}

/** Same iframe params the watch player uses, plus an optional start time. */
export function playbackParams(startSeconds?: number): string {
  const params = new URLSearchParams();
  params.set("enablejsapi", "1");
  params.set("color", "red");
  params.set("cc_load_policy", "0");
  params.set("cc_lang_pref", "en");
  if (startSeconds != null && Number.isFinite(startSeconds) && startSeconds > 0) {
    params.set("start", String(Math.floor(startSeconds)));
  }
  return params.toString();
}

function discardPrimed(): void {
  if (!primed) return;
  const { element, host } = primed;
  primed = null;
  window.clearTimeout(discardTimer);
  try {
    const iframe = element.querySelector("iframe");
    if (iframe) iframe.src = "about:blank";
  } catch {
    /* already gone */
  }
  host.remove();
}

/**
 * Build the player inside the tap that opens a video. Safari and mobile
 * browsers only autoplay when `activate()` runs in that tap. A later effect
 * can attach to the player, but it cannot start it.
 *
 * No-op until the YouTube API is actually ready. Falling through leaves the
 * poster, which still plays on tap.
 */
export function primeYouTubePlayback(videoId: string, params: string): void {
  if (!videoId || typeof document === "undefined") return;
  if (!customElements.get("lite-youtube") || !window.YT?.Player) return;
  if (primed?.videoId === videoId && primed.element.isConnected) return;
  discardPrimed();

  const host = document.createElement("div");
  host.setAttribute("data-ct-primed-host", videoId);
  host.style.cssText =
    "position:fixed;left:0;top:0;width:100vw;height:100dvh;opacity:0;pointer-events:none;";
  const element = document.createElement("lite-youtube");
  element.setAttribute("videoid", videoId);
  element.setAttribute("params", params);
  element.setAttribute("js-api", "");
  element.setAttribute(GESTURE_ATTR, "1");
  element.style.cssText = "display:block;width:100%;height:100%;";
  host.appendChild(element);
  document.body.appendChild(host);
  const player = element as HTMLElement & { activate?: () => void };
  try {
    player.activate?.();
  } catch {
    discardPrimed();
    return;
  }
  primed = { videoId, element, host };
  discardTimer = window.setTimeout(() => {
    if (primed?.element === element && element.parentElement === host) {
      discardPrimed();
    }
  }, 8000);
}

/** Move a player started by the opening tap into the page's player slot. */
export function claimPrimedYouTube(
  videoId: string,
  slot: HTMLElement,
): HTMLElement | null {
  if (!primed || primed.videoId !== videoId) return null;
  const { element, host } = primed;
  primed = null;
  window.clearTimeout(discardTimer);
  element.style.cssText = "display:block;width:100%;max-width:100%;";
  slot.appendChild(element);
  host.remove();
  return element;
}

/**
 * True once per gesture-started player. Clearing the mark means a later
 * remount of a dead cached element still gets a fresh poster.
 */
export function consumeGestureStart(root: HTMLElement | null): boolean {
  if (!root) return false;
  const el = root.matches?.("lite-youtube")
    ? root
    : root.querySelector("lite-youtube");
  if (!el || el.getAttribute(GESTURE_ATTR) !== "1") return false;
  el.removeAttribute(GESTURE_ATTR);
  return true;
}

function playerTargetFromHref(href: string): { videoId: string; params: string } | null {
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin) return null;
  const watch = url.pathname.match(/^\/watch\/([^/]+)\/?$/);
  const shorts = url.pathname.match(/^\/shorts\/([^/]+)\/?$/);
  if (!watch && !shorts) return null;
  const videoId = decodeURIComponent((watch ?? shorts)![1]);
  if (!watch) return { videoId, params: playbackParams() };
  const start = Number(url.searchParams.get("t"));
  return {
    videoId,
    params: playbackParams(Number.isFinite(start) ? start : undefined),
  };
}

/** Warm the player code, then start playback on the tap that opens a watch or short. */
export function installYouTubePlaybackPrime(): () => void {
  void loadLiteModule();
  void loadYouTubeIframeApi().catch(() => {
    /* poster tap still plays */
  });
  const onClick = (event: MouseEvent) => {
    if (event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest("a[href]");
    if (!(anchor instanceof HTMLAnchorElement)) return;
    if (anchor.getAttribute("target") === "_blank") return;
    const next = playerTargetFromHref(anchor.href);
    if (!next) return;
    primeYouTubePlayback(next.videoId, next.params);
  };
  document.addEventListener("click", onClick, true);
  return () => document.removeEventListener("click", onClick, true);
}
