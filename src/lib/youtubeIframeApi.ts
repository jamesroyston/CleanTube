type YouTubeNamespace = {
  Player?: new (...args: unknown[]) => YT.Player;
  ready?: (callback: () => void) => void;
};

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let loading: Promise<void> | null = null;

/**
 * lite-youtube's own loader treats `window.YT` as ready as soon as the
 * bootstrap stub exists, then `await`s a promise it never created. `activate()`
 * throws, the poster is marked started, and the play button is disabled.
 * Wait until `YT.Player` exists, using YouTube's documented callback.
 */
export function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (loading) return loading;

  loading = new Promise((resolve, reject) => {
    let settled = false;
    let timer = 0;
    const finish = () => {
      if (settled || !window.YT?.Player) return;
      settled = true;
      window.clearInterval(timer);
      resolve();
    };
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      try {
        previous?.();
      } catch {
        /* another embed's callback */
      }
      finish();
    };
    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(script);
    }
    const started = Date.now();
    timer = window.setInterval(() => {
      finish();
      if (!settled && Date.now() - started > 12_000) {
        settled = true;
        window.clearInterval(timer);
        loading = null;
        reject(new Error("YouTube player API did not load"));
      }
    }, 40);
  });

  return loading;
}
