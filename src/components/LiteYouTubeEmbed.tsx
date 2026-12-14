"use client";

import Box from "@mui/material/Box";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

import { useCloudLibrary } from "@/context/CloudLibraryContext";
import { isNearlyCompleteWatch } from "@/lib/cloudLibrary/sync";
import { useGlobalYoutubeShortcuts } from "@/hooks/useGlobalYoutubeShortcuts";
import {
  captionsEnabled,
  ensurePlayerVolume100,
  suppressDefaultCaptions,
  resyncPlayerSize,
} from "@/lib/youtubePlayerControls";
import {
  ensureYoutubeIframeAllowsPiP,
  getAttachedLiteYoutubePlayer,
  isLiteYoutubeElementActivated,
  isYoutubePlayerAttached,
  readPlayerCurrentTime,
  readPlayerDuration,
  releaseLiteYoutubePlayer,
  stopLiteYoutubePlayer,
} from "@/lib/youtubePlayer";
import { registerWatchPlayerStop } from "@/lib/watchPlayerLifecycle";
import { playerResetToOpenedPosition } from "@/lib/watchProgressSample";
import { MOBILE_LANDSCAPE } from "@/lib/mobileLandscape";
import { MOBILE_PORTRAIT } from "@/lib/watchLayoutSx";

import "lite-youtube-embed/src/lite-yt-embed.css";

const PROGRESS_SAMPLE_INTERVAL_MS = 1_000;
/** Default 15s; see docs/decisions/watch-progress-persistence.md (Hobby may use 30s). */
const SIGNED_IN_CLOUD_SYNC_INTERVAL_MS = 15_000;
/** Swallow lite-youtube's remount autoplay long enough to re-apply a user pause. */
const REMOUNT_PAUSE_HOLD_MS = 750;
/**
 * A caption change this soon after the YouTube frame is focused is the viewer
 * using the player's CC button, not the account default loading in.
 */
const CAPTION_CC_GESTURE_MS = 1_500;

let liteYtLoad: Promise<unknown> | null = null;
let liteYtModuleReady = false;

function loadLiteYt() {
  if (!liteYtLoad) {
    liteYtLoad = import("lite-youtube-embed/src/lite-yt-embed.js").then(
      (mod) => {
        liteYtModuleReady = true;
        const ctor = customElements.get("lite-youtube") as
          | (CustomElementConstructor & { warmConnections?: () => void })
          | undefined;
        ctor?.warmConnections?.();
        return mod;
      },
    );
  }
  return liteYtLoad;
}

/** Warm the lite-yt module during watch progress / auth resolution to avoid a second skeleton. */
export function preloadLiteYoutubeEmbed() {
  void loadLiteYt();
}

const THEATRE_VIEWPORT_RESERVE = "152px";

/** Fill the landscape 16:9 shell. */
const LANDSCAPE_FIT_SX = {
  width: "100%",
  height: "100%",
  overflow: "hidden",
} as const;

/** Give up on a hung `getYTPlayer()` (iOS after background) and remount. */
const ATTACH_PLAYER_TIMEOUT_MS = 4_000;
const ATTACH_REMOUNT_LIMIT = 2;

type LiteYouTubeEmbedProps = {
  videoId: string;
  title?: string;
  thumbnailUrl?: string;
  channelName?: string;
  /** Iframe `start` in seconds (from `?t=` on the watch page). */
  startSeconds?: number;
  enableGlobalShortcuts?: boolean;
  theatreMaximize?: boolean;
  /** Shared shell ref for watch toolbar / external controls. */
  playerShellRef?: RefObject<HTMLDivElement | null>;
  onPlayerApiReady?: (ready: boolean) => void;
};

/** Lock iframe `start` for this video so progress saves do not remount the player. */
function useCommittedStartSeconds(videoId: string, startSeconds?: number) {
  const commitRef = useRef<{ videoId: string; start: number | undefined }>({
    videoId: "",
    start: undefined,
  });

  const normalizedStart =
    startSeconds != null &&
    Number.isFinite(startSeconds) &&
    startSeconds > 0
      ? Math.floor(startSeconds)
      : undefined;

  if (commitRef.current.videoId !== videoId) {
    commitRef.current = { videoId, start: normalizedStart };
  } else if (
    (commitRef.current.start == null || commitRef.current.start <= 0) &&
    normalizedStart != null &&
    normalizedStart > 0
  ) {
    commitRef.current.start = normalizedStart;
  }

  return commitRef.current.start;
}

export function LiteYouTubeEmbed({
  videoId,
  title,
  thumbnailUrl,
  channelName,
  startSeconds,
  enableGlobalShortcuts = true,
  theatreMaximize = false,
  playerShellRef,
  onPlayerApiReady,
}: LiteYouTubeEmbedProps) {
  const { upsertWatchProgress, canPersistLibrary } = useCloudLibrary();
  const [ready, setReady] = useState(liteYtModuleReady);
  const [playerGeneration, setPlayerGeneration] = useState(0);
  const attachFailRef = useRef(0);
  const shellRef = useRef<HTMLDivElement>(null);
  const assignShellRef = useCallback(
    (node: HTMLDivElement | null) => {
      shellRef.current = node;
      if (playerShellRef && "current" in playerShellRef) {
        (
          playerShellRef as RefObject<HTMLDivElement | null> & {
            current: HTMLDivElement | null;
          }
        ).current = node;
      }
    },
    [playerShellRef],
  );
  const ytPlayerRef = useRef<YT.Player | null>(null);
  const playerApiReadyRef = useRef(false);
  const lastRecordedSecondsRef = useRef(-1);
  const lastLocalPersistedSecondsRef = useRef(-1);
  const lastCloudSyncedSecondsRef = useRef(-1);
  /** Seek / scrub in progress. The clock still shows the pre-seek time. */
  const acceptDiscontinuityRef = useRef(false);
  /** Position when the current scrub started, so we can tell when it landed. */
  const seekAnchorRef = useRef(-1);
  /**
   * A one-off reading far ahead of playback. Not stored until the next sample
   * is still there, so a spike cannot make the next open skip forward.
   */
  const pendingSpikeRef = useRef<{ seconds: number; atMs: number } | null>(
    null,
  );
  const playingRef = useRef(false);
  /** User explicitly paused. A player remount must not autoplay over that. */
  const userPausedRef = useRef(false);
  const recordProgressRef = useRef<
    (opts?: {
      force?: boolean;
      syncCloud?: boolean;
      deferDisk?: boolean;
      persistLocal?: boolean;
      /** Read after a scrub has had time to move the clock. */
      fromSeek?: boolean;
    }) => Promise<void>
  >(async () => {});

  const start = useCommittedStartSeconds(videoId, startSeconds);

  useEffect(() => {
    if (liteYtModuleReady) {
      setReady(true);
      return;
    }
    void loadLiteYt().then(() => setReady(true));
  }, []);

  useEffect(() => {
    ytPlayerRef.current = null;
    playerApiReadyRef.current = false;
    playingRef.current = false;
    userPausedRef.current = false;
    lastRecordedSecondsRef.current = -1;
    lastLocalPersistedSecondsRef.current = -1;
    lastCloudSyncedSecondsRef.current = -1;
    acceptDiscontinuityRef.current = false;
    seekAnchorRef.current = -1;
    pendingSpikeRef.current = null;
    attachFailRef.current = 0;
  }, [videoId]);

  useGlobalYoutubeShortcuts(
    shellRef,
    videoId,
    enableGlobalShortcuts && ready,
    playerApiReadyRef,
  );

  /**
   * iOS can leave the iframe sized to the pre-rotation window, so the player
   * overflows its shell. Hand the player the shell size once the layout has
   * settled — not on every resize, which rebuffers a scrub.
   */
  useEffect(() => {
    if (!ready) return;
    const timers: number[] = [];
    const fitPlayer = () => {
      if (document.fullscreenElement) return;
      const webkitFs = (
        document as Document & { webkitFullscreenElement?: Element | null }
      ).webkitFullscreenElement;
      if (webkitFs) return;
      const shell = shellRef.current;
      if (!shell) return;
      const width = shell.clientWidth;
      const height = shell.clientHeight;
      if (width < 2 || height < 2) return;
      resyncPlayerSize(ytPlayerRef.current, { width, height });
    };
    const scheduleFit = () => {
      for (const timer of timers) window.clearTimeout(timer);
      timers.length = 0;
      fitPlayer();
      for (const delay of [50, 200, 500]) {
        timers.push(window.setTimeout(fitPlayer, delay));
      }
    };
    scheduleFit();
    window.addEventListener("orientationchange", scheduleFit);
    const shell = shellRef.current;
    let resizeTimer = 0;
    const onShellResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(fitPlayer, 200);
    };
    const observer =
      shell && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(onShellResize)
        : null;
    if (shell && observer) observer.observe(shell);
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
      window.clearTimeout(resizeTimer);
      observer?.disconnect();
      window.removeEventListener("orientationchange", scheduleFit);
    };
  }, [ready, videoId, playerGeneration]);

  const iframeStart = start;
  const params = new URLSearchParams();
  params.set("enablejsapi", "1");
  params.set("color", "red");
  params.set("cc_load_policy", "0");
  if (iframeStart != null) params.set("start", String(iframeStart));

  const recordProgress = useCallback(
    async ({
      force = false,
      syncCloud = false,
      deferDisk = false,
      persistLocal = false,
      fromSeek = false,
    }: {
      force?: boolean;
      syncCloud?: boolean;
      deferDisk?: boolean;
      persistLocal?: boolean;
      fromSeek?: boolean;
    } = {}) => {
      if (!canPersistLibrary) return;
      const root = shellRef.current;
      if (!root) return;

      let player: YT.Player | null = ytPlayerRef.current;
      if (!isYoutubePlayerAttached(player)) {
        /**
         * iOS can detach the iframe before the background flush runs. The
         * position already sampled still has to reach disk or the next
         * resume keeps an older timestamp.
         */
        if (
          (force || syncCloud || persistLocal) &&
          lastRecordedSecondsRef.current > 0
        ) {
          if (syncCloud || force) {
            lastCloudSyncedSecondsRef.current =
              lastRecordedSecondsRef.current;
          }
          lastLocalPersistedSecondsRef.current =
            lastRecordedSecondsRef.current;
          void upsertWatchProgress(
            {
              videoId,
              title: title ?? "Video",
              thumbnailUrl:
                thumbnailUrl ??
                `https://i.ytimg.com/vi/${videoId}/sddefault.jpg`,
              channelName: channelName ?? "Unknown channel",
              lastPositionSeconds: lastRecordedSecondsRef.current,
            },
            { syncCloud: force, persistLocal: true },
          );
        }
        if (!force) return;
        player = await getAttachedLiteYoutubePlayer(root);
        if (!player) {
          ytPlayerRef.current = null;
          return;
        }
        ytPlayerRef.current = player;
      }

      if (!player) return;

      const currentTime = readPlayerCurrentTime(player);
      const lastGood = lastRecordedSecondsRef.current;
      if (currentTime == null && !(force && lastGood > 0)) {
        return;
      }
      let currentSeconds =
        currentTime == null
          ? lastGood
          : Math.max(0, Math.floor(currentTime));
      if (currentSeconds === 0 && lastGood > 0) {
        currentSeconds = lastGood;
      }
      if (currentSeconds <= 0 && lastGood <= 0) return;
      if (!force && !fromSeek && lastGood >= 0) {
        const delta = currentSeconds - lastGood;
        if (delta > 15) {
          const pending = pendingSpikeRef.current;
          const now = Date.now();
          const confirmed =
            pending != null &&
            now - pending.atMs >= 400 &&
            currentSeconds >= pending.seconds - 1;
          if (!confirmed) {
            pendingSpikeRef.current = {
              seconds: currentSeconds,
              atMs: pending?.atMs ?? now,
            };
            return;
          }
          pendingSpikeRef.current = null;
        } else {
          pendingSpikeRef.current = null;
        }
      }
      const anchor = seekAnchorRef.current;
      const seekLanded =
        fromSeek &&
        currentTime != null &&
        (anchor < 0 || Math.abs(currentSeconds - anchor) > 2);
      if (fromSeek && !seekLanded) {
        return;
      }
      /**
       * A pause, hide, or kill is a save event: store the position the player
       * is actually reporting, including a rewind or a long seek. The quiet
       * one-second sample still ignores a one-off spike. The only reading we
       * drop on a save is 0, or a background snap back to the time the video
       * opened at.
       */
      const openedAt = iframeStart ?? 0;
      const snappedToOpen = playerResetToOpenedPosition({
        currentSeconds,
        lastRecordedSeconds: lastGood,
        openedAtSeconds: openedAt,
        seekLanded,
      });
      if (snappedToOpen) {
        currentSeconds = lastGood;
      }
      if (seekLanded) acceptDiscontinuityRef.current = false;

      const durationRaw = readPlayerDuration(player);
      const durationSeconds =
        durationRaw != null ? Math.floor(durationRaw) : undefined;
      const completed = isNearlyCompleteWatch(durationSeconds, currentSeconds);
      const positionChanged =
        Math.abs(currentSeconds - lastRecordedSecondsRef.current) >= 1;

      if (!force) {
        if (
          syncCloud &&
          currentSeconds === lastCloudSyncedSecondsRef.current
        ) {
          return;
        }
        if (
          persistLocal &&
          !syncCloud &&
          currentSeconds === lastLocalPersistedSecondsRef.current
        ) {
          return;
        }
        if (!syncCloud && !persistLocal && !positionChanged) return;
      }

      lastRecordedSecondsRef.current = currentSeconds;
      if (syncCloud) {
        lastCloudSyncedSecondsRef.current = currentSeconds;
        lastLocalPersistedSecondsRef.current = currentSeconds;
      } else if (persistLocal) {
        lastLocalPersistedSecondsRef.current = currentSeconds;
      }
      void upsertWatchProgress(
        {
          videoId,
          title: title ?? "Video",
          thumbnailUrl:
            thumbnailUrl ?? `https://i.ytimg.com/vi/${videoId}/sddefault.jpg`,
          channelName: channelName ?? "Unknown channel",
          lastPositionSeconds: currentSeconds,
          durationSeconds,
          completed,
        },
        {
          syncCloud,
          deferDisk,
          persistLocal: persistLocal || seekLanded,
        },
      );
    },
    [canPersistLibrary, channelName, thumbnailUrl, title, upsertWatchProgress, videoId],
  );

  recordProgressRef.current = recordProgress;

  const stopPlayer = useCallback(() => {
    stopLiteYoutubePlayer(ytPlayerRef.current);
    playingRef.current = false;
  }, []);

  /**
   * Navigation handlers run before React unmounts the watch page. Persist while
   * the iframe is still attached: once `stopVideo()` or the unmount release
   * destroys it, the player may no longer expose the position the viewer left.
   */
  const flushAndStopPlayer = useCallback(() => {
    void recordProgressRef.current({
      force: true,
      syncCloud: true,
      persistLocal: true,
    });
    stopPlayer();
  }, [stopPlayer]);

  const releasePlayer = useCallback(() => {
    releaseLiteYoutubePlayer(ytPlayerRef.current);
    ytPlayerRef.current = null;
    playerApiReadyRef.current = false;
    playingRef.current = false;
    onPlayerApiReady?.(false);
  }, [onPlayerApiReady]);

  useEffect(() => {
    const unregister = registerWatchPlayerStop(flushAndStopPlayer);
    return () => {
      unregister();
      flushAndStopPlayer();
      releasePlayer();
    };
  }, [flushAndStopPlayer, releasePlayer]);

  useEffect(() => {
    if (!ready) return;

    let cancelled = false;
    let attachedPlayer: YT.Player | null = null;
    let holdPause = userPausedRef.current;
    const clearHoldPause = window.setTimeout(() => {
      holdPause = false;
    }, REMOUNT_PAUSE_HOLD_MS);

    /** Off for this playback only. A new video starts off again. */
    let captionsOff = true;
    let sawOffAt = 0;
    let iframeGestureAt = 0;
    let holdSuppression = false;
    let suppressingCaptions = false;
    let captionPoll = 0;
    const onIframeFocus = () => {
      if (document.activeElement instanceof HTMLIFrameElement) {
        iframeGestureAt = Date.now();
      }
    };
    const onCaptionKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key !== "c" && event.key !== "C") return;
      /** Let the shortcut finish toggling, then remember the result. */
      holdSuppression = true;
      window.setTimeout(() => {
        const player = attachedPlayer;
        holdSuppression = false;
        if (!isYoutubePlayerAttached(player)) return;
        const on = captionsEnabled(player);
        captionsOff = !on;
        if (!on) sawOffAt = Date.now();
      }, 400);
    };
    const forceCaptionsOff = (player: YT.Player) => {
      if (!captionsOff || holdSuppression || !isYoutubePlayerAttached(player)) {
        return;
      }
      if (!captionsEnabled(player)) {
        if (sawOffAt === 0) sawOffAt = Date.now();
        return;
      }
      const now = Date.now();
      const stableOff = sawOffAt > 0 && now - sawOffAt > 2_000;
      const viewerTurnedOn =
        stableOff &&
        iframeGestureAt > sawOffAt &&
        now - iframeGestureAt < CAPTION_CC_GESTURE_MS;
      if (viewerTurnedOn) {
        captionsOff = false;
        return;
      }
      suppressingCaptions = true;
      try {
        suppressDefaultCaptions(player);
      } finally {
        suppressingCaptions = false;
      }
    };
    const onApiChange = () => {
      if (suppressingCaptions) return;
      const player = attachedPlayer;
      if (!isYoutubePlayerAttached(player)) return;
      forceCaptionsOff(player);
    };

    const onStateChange = (event: YT.OnStateChangeEvent) => {
      const player = attachedPlayer;
      if (!isYoutubePlayerAttached(player)) return;
      const state = event.data;
      forceCaptionsOff(player);
      if (state === YT.PlayerState.BUFFERING) {
        playingRef.current = false;
        acceptDiscontinuityRef.current = true;
        seekAnchorRef.current = lastRecordedSecondsRef.current;
        /**
         * The clock is still on the pre-seek time for a moment. Read again
         * after it moves, and do not clear the scrub on the stale read.
         */
        for (const delay of [400, 1000]) {
          window.setTimeout(() => {
            if (!acceptDiscontinuityRef.current) return;
            void recordProgressRef.current({
              force: true,
              syncCloud: true,
              fromSeek: true,
            });
          }, delay);
        }
        return;
      }
      if (state === YT.PlayerState.PLAYING) {
        if (holdPause) {
          holdPause = false;
          try {
            player.pauseVideo();
          } catch {
            /* not ready */
          }
          playingRef.current = false;
          return;
        }
        playingRef.current = true;
        userPausedRef.current = false;
        return;
      }
      playingRef.current = false;
      if (state === YT.PlayerState.PAUSED) {
        userPausedRef.current = true;
      }
      if (state === YT.PlayerState.PAUSED || state === YT.PlayerState.ENDED) {
        void recordProgressRef.current({
          force: true,
          syncCloud: true,
        });
        /**
         * A scrub often pauses without a buffering event, and the clock is
         * still on the old time. Look again once it has moved.
         */
        if (!acceptDiscontinuityRef.current) {
          acceptDiscontinuityRef.current = true;
          seekAnchorRef.current = lastRecordedSecondsRef.current;
          window.setTimeout(() => {
            if (!acceptDiscontinuityRef.current) return;
            void recordProgressRef.current({
              force: true,
              syncCloud: true,
              fromSeek: true,
            });
          }, 800);
        }
      }
    };

    // The App Router keeps the watch page's DOM cached, so re-opening the same
    // video reconnects a <lite-youtube> that was already activated against a now
    // destroyed player. Reviving it in place races lite-youtube's async
    // activation and spawns a duplicate (background-audio) iframe, so force a
    // fresh element via the key bump instead; this effect re-runs cleanly after.
    if (isLiteYoutubeElementActivated(shellRef.current)) {
      window.clearTimeout(clearHoldPause);
      setPlayerGeneration((g) => g + 1);
      return;
    }

    void (async () => {
      const root = shellRef.current;
      if (!root) return;
      const initial = root.querySelector("lite-youtube") as
        | (HTMLElement & { activate?: () => void })
        | null;
      if (initial && !initial.classList.contains("lyt-activated")) {
        initial.activate?.();
      }
      for (let i = 0; i < 80 && !cancelled; i++) {
        const el = root.querySelector("lite-youtube");
        if (
          !el ||
          typeof (el as { getYTPlayer?: unknown }).getYTPlayer !== "function"
        ) {
          await new Promise((r) => setTimeout(r, 100));
          continue;
        }
        const player = await getAttachedLiteYoutubePlayer(
          root,
          ATTACH_PLAYER_TIMEOUT_MS,
        );
        if (cancelled) return;
        if (!player) {
          if (attachFailRef.current >= ATTACH_REMOUNT_LIMIT) return;
          attachFailRef.current += 1;
          setPlayerGeneration((g) => g + 1);
          return;
        }
        attachedPlayer = player;
        ytPlayerRef.current = player;
        playerApiReadyRef.current = true;
        attachFailRef.current = 0;
        ensurePlayerVolume100(player);
        ensureYoutubeIframeAllowsPiP(player);
        forceCaptionsOff(player);
        player.addEventListener("onApiChange", onApiChange);
        window.addEventListener("keydown", onCaptionKey);
        window.addEventListener("blur", onIframeFocus);
        captionPoll = window.setInterval(() => {
          if (cancelled || !captionsOff) return;
          if (!isYoutubePlayerAttached(player)) return;
          forceCaptionsOff(player);
        }, 2_000);
        if (userPausedRef.current) {
          try {
            player.pauseVideo();
          } catch {
            /* not ready */
          }
          playingRef.current = false;
        }
        onPlayerApiReady?.(true);
        const shell = shellRef.current;
        if (shell) {
          resyncPlayerSize(player, {
            width: shell.clientWidth,
            height: shell.clientHeight,
          });
        }
        player.addEventListener("onStateChange", onStateChange);
        return;
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(clearHoldPause);
      window.clearInterval(captionPoll);
      window.removeEventListener("keydown", onCaptionKey);
      window.removeEventListener("blur", onIframeFocus);
      if (attachedPlayer && isYoutubePlayerAttached(attachedPlayer)) {
        try {
          attachedPlayer.removeEventListener("onStateChange", onStateChange);
          attachedPlayer.removeEventListener("onApiChange", onApiChange);
        } catch {
          /* ignore */
        }
      }
    };
  }, [ready, videoId, playerGeneration, onPlayerApiReady]);

  useEffect(() => {
    if (!ready || !canPersistLibrary) return;

    const sampleIfSettled = (opts?: {
      syncCloud?: boolean;
      deferDisk?: boolean;
      persistLocal?: boolean;
    }) => {
      /**
       * The iframe can keep playing without delivering a PLAYING event or a
       * reliable state read. The changing playhead is the source of truth;
       * recordProgress deduplicates paused positions before disk/cloud writes.
       */
      void recordProgressRef.current(opts);
    };

    const sampleInterval = window.setInterval(() => {
      sampleIfSettled();
    }, PROGRESS_SAMPLE_INTERVAL_MS);

    const localInterval = window.setInterval(() => {
      sampleIfSettled({ persistLocal: true });
    }, 5_000);

    const persistInterval = window.setInterval(() => {
      sampleIfSettled({ syncCloud: true });
    }, SIGNED_IN_CLOUD_SYNC_INTERVAL_MS);

    const flush = () => {
      void recordProgressRef.current({
        force: true,
        syncCloud: true,
      });
    };

    const flushIfHidden = () => {
      if (document.visibilityState === "hidden") flush();
    };

    const enforcePauseIfUserPaused = () => {
      if (document.visibilityState !== "visible" || !userPausedRef.current) {
        return;
      }
      const player = ytPlayerRef.current;
      if (!isYoutubePlayerAttached(player)) return;
      try {
        if (player!.getPlayerState() === YT.PlayerState.PLAYING) {
          player!.pauseVideo();
        }
      } catch {
        /* not ready */
      }
    };

    const onVisibilityChange = () => {
      flushIfHidden();
      enforcePauseIfUserPaused();
    };

    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibilityChange);
    if ("onfreeze" in document) {
      document.addEventListener("freeze", flush);
    }

    return () => {
      window.clearInterval(sampleInterval);
      window.clearInterval(localInterval);
      window.clearInterval(persistInterval);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if ("onfreeze" in document) {
        document.removeEventListener("freeze", flush);
      }
      flush();
    };
  }, [canPersistLibrary, ready]);

  const shellSx = theatreMaximize
    ? {
        width: "100%",
        maxWidth: `min(100%, calc((100dvh - ${THEATRE_VIEWPORT_RESERVE}) * 16 / 9))`,
        maxHeight: `calc(100dvh - ${THEATRE_VIEWPORT_RESERVE})`,
        aspectRatio: "16 / 9",
        "@media (min-aspect-ratio: 1/1)": {
          maxWidth: "100%",
          maxHeight: "none",
        },
        "& lite-youtube": { borderRadius: 1, overflow: "hidden" },
      }
    : {
        width: "100%",
        "& lite-youtube": {
          borderRadius: 1,
          overflow: "hidden",
          [MOBILE_PORTRAIT]: { borderRadius: 0 },
          [MOBILE_LANDSCAPE]: { borderRadius: 0 },
        },
        [MOBILE_LANDSCAPE]: LANDSCAPE_FIT_SX,
      };

  if (!ready) {
    const skeleton = (
      <Box
        sx={{
          ...shellSx,
          aspectRatio: "16 / 9",
          borderRadius: 1,
          bgcolor: "action.hover",
          [MOBILE_PORTRAIT]: { borderRadius: 0 },
          [MOBILE_LANDSCAPE]: { ...LANDSCAPE_FIT_SX, borderRadius: 0 },
        }}
      />
    );
    return theatreMaximize ? (
      <Box
        sx={{
          width: "100%",
          display: "flex",
          justifyContent: "center",
        }}
      >
        {skeleton}
      </Box>
    ) : (
      skeleton
    );
  }

  const player = (
    <Box ref={assignShellRef} sx={shellSx}>
      <lite-youtube
        key={`${videoId}-${playerGeneration}`}
        videoid={videoId}
        title={title ?? ""}
        params={params.toString()}
        {...{ "js-api": "" }}
        style={{
          width: "100%",
          maxWidth: "100%",
          display: "block",
        }}
      />
    </Box>
  );

  return theatreMaximize ? (
    <Box
      sx={{
        width: "100%",
        display: "flex",
        justifyContent: "center",
      }}
    >
      {player}
    </Box>
  ) : (
    player
  );
}
