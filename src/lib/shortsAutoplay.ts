const EMBED_PARAMS =
  "autoplay=1&playsinline=1&rel=0&modestbranding=1&cc_load_policy=0&cc_lang_pref=en";

type LiteShort = HTMLElement & {
  activate?: () => Promise<void> | void;
  getYTPlayer?: () => Promise<YT.Player | undefined>;
};

let warmPromise: Promise<void> | null = null;

/** Load the player element before the tap, so activate() can run inside the tap. */
export function warmShortsPlayer(): void {
  if (typeof window === "undefined" || warmPromise) return;
  warmPromise = import("lite-youtube-embed/src/lite-yt-embed.js").then(
    () => undefined,
  );
}

function activeElement(): LiteShort | null {
  const el = document.getElementById("ct-short-el");
  return el instanceof HTMLElement ? (el as LiteShort) : null;
}

/**
 * Start a short inside the user's tap. Mobile browsers ignore autoplay that
 * begins later, after the shorts page has mounted.
 */
export function beginShortPlayback(videoId: string): void {
  if (typeof document === "undefined" || !videoId) return;
  if (!customElements.get("lite-youtube")) {
    warmShortsPlayer();
    return;
  }
  const current = activeElement();
  if (
    current?.getAttribute("videoid") === videoId &&
    current.classList.contains("lyt-activated")
  ) {
    return;
  }
  current?.remove();
  const el = document.createElement("lite-youtube") as LiteShort;
  el.id = "ct-short-el";
  el.setAttribute("videoid", videoId);
  el.setAttribute("params", EMBED_PARAMS);
  el.setAttribute("js-api", "");
  el.style.cssText = "display:block;width:100%;height:100%;";
  const slot = document.getElementById("ct-short-slot") ?? document.body;
  slot.appendChild(el);
  void el.activate?.();
}

export function stopShortPlayback(): void {
  const el = activeElement();
  if (!el) return;
  const iframe = el.querySelector("iframe");
  if (typeof el.getYTPlayer === "function") {
    void el
      .getYTPlayer()
      .then((player) => {
        try {
          player?.stopVideo();
          player?.destroy();
        } catch {
          /* already gone */
        }
      })
      .catch(() => undefined);
  }
  if (iframe) iframe.src = "about:blank";
  el.remove();
}
