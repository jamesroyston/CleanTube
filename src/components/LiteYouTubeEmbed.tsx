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
import {
  decidePlaybackSample,
  durationForProgress,
  RESUME_MATCH_SECONDS,
  shouldAbandonFailedResume,
  shouldIgnoreSampleDuringResume,
  type PlaybackSample,
} from "@/lib/watchProgressSample";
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
/** Clock sitting away from the resume target this long means seek failed. */
const RESUME_AT_START_MS = 400;
/** Keep trying while playback is still sitting on the opening frame. */
const RESUME_SEEK_WINDOW_MS = 12_000;

/**
 * Seek to `target` when the player is alive but not at that time.
 * lite-youtube's onReady `playVideo()` often drops the iframe `start` param.
 * Returns a cancel function.
 */
function scheduleOpenResume(
  player: YT.Player,
  target: number,
  onDone: (landed: boolean) => void,
): () => void {
  let awayFromTargetMs = 0;
  let lastTick = Date.now();
  let seekCount = 0;
  const started = Date.now();

  const finish = (landed: boolean) => {
    window.clearInterval(timer);
    onDone(landed);
  };

  const trySeek = () => {
    if (seekCount >= 4) return;
    try {
      player.seekTo(target, true);
      seekCount += 1;
    } catch {
      /* not ready */
    }
  };

  // First attempt as soon as the API is attached.
  trySeek();

  const timer = window.setInterval(() => {
    const now = Date.now();
    const dt = now - lastTick;
    lastTick = now;
    if (!isYoutubePlayerAttached(player) || now - started > RESUME_SEEK_WINDOW_MS) {
      finish(false);
      return;
    }
    const current = readPlayerCurrentTime(player);
    if (current != null && Math.abs(current - target) < RESUME_MATCH_SECONDS) {
      finish(true);
      return;
    }
    if (current != null && current > target + RESUME_MATCH_SECONDS) {
      finish(true);
      return;
    }

    let state: number | undefined;
    try {
      state = player.getPlayerState();
    } catch {
      state = undefined;
    }
    const clockReadable = current != null;
    const notAtTarget =
      current == null || Math.abs(current - target) >= RESUME_MATCH_SECONDS;
    const playerAlive =
      state === YT.PlayerState.PLAYING ||
      state === YT.PlayerState.PAUSED ||
      state === YT.PlayerState.BUFFERING ||
      state === YT.PlayerState.CUED;

    if (clockReadable && notAtTarget) {
      awayFromTargetMs += dt;
    } else {
      awayFromTargetMs = 0;
    }

    if (playerAlive && notAtTarget && awayFromTargetMs >= RESUME_AT_START_MS) {
      trySeek();
      awayFromTargetMs = 0;
    }

    // Seek never stuck. Let progress tracking follow the real clock.
    if (
      current != null &&
      current >= RESUME_MATCH_SECONDS &&
      seekCount >= 2 &&
      Math.abs(current - target) >= RESUME_MATCH_SECONDS
    ) {
      finish(false);
    }
  }, 200);
  return () => {
    window.clearInterval(timer);
  };
}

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
  /** Position last sent to the account. A kill before the next checkpoint keeps this. */
  const lastCloudWriteSecondsRef = useRef(-1);
  /** Big jump waiting on a second read before it is stored. */
  const pendingSampleRef = useRef<PlaybackSample | null>(null);
  const playingRef = useRef(false);
  /** User explicitly paused. A player remount must not autoplay over that. */
  const userPausedRef = useRef(false);
  /** stopVideo is in progress. Readings from that teardown are not a seek. */
  const suppressSeekConfirmRef = useRef(false);
  /** Resume seek hasn't reached the saved time yet. Ignore the opening clock. */
  const resumeArmedRef = useRef(false);
  /** Desired seek target while resumeArmed. Not written as progress until landed. */
  const resumeDesiredRef = useRef(0);
  /** How long the clock has been away from the resume target during this open. */
  const resumeWatchedAwayMsRef = useRef(0);
  const resumeAwayTickRef = useRef(0);
  const resumeCancelRef = useRef<(() => void) | null>(null);
  const openStartRef = useRef(0);
  const resumeTargetRef = useRef(0);
  const recordProgressRef = useRef<
    (opts?: {
      force?: boolean;
      syncCloud?: boolean;
      deferDisk?: boolean;
      persistLocal?: boolean;
      lifecycleFlush?: boolean;
    }) => Promise<void>
  >(async () => {});

  const start = useCommittedStartSeconds(videoId, startSeconds);
  const resumeTarget =
    startSeconds != null &&
    Number.isFinite(startSeconds) &&
    startSeconds > 1
      ? Math.floor(startSeconds)
      : 0;
  resumeTargetRef.current = resumeTarget;
  /**
   * Background snaps return to wherever playback actually opened. That is 0
   * until a resume seek lands. Using the desired start here made a failed
   * resume look like a snap back to the old checkpoint on leave.
   */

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
    lastCloudWriteSecondsRef.current = -1;
    pendingSampleRef.current = null;
    suppressSeekConfirmRef.current = false;
    resumeArmedRef.current = false;
    resumeDesiredRef.current = 0;
    resumeWatchedAwayMsRef.current = 0;
    resumeAwayTickRef.current = 0;
    openStartRef.current = 0;
    resumeCancelRef.current?.();
    resumeCancelRef.current = null;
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
      lifecycleFlush = false,
    }: {
      force?: boolean;
      syncCloud?: boolean;
      deferDisk?: boolean;
      persistLocal?: boolean;
      /** Hide, stop, or unmount. Do not treat a snapped clock as a seek. */
      lifecycleFlush?: boolean;
    } = {}) => {
      if (!canPersistLibrary) return;
      const root = shellRef.current;
      if (!root || !playerApiReadyRef.current) return;

      const hidden =
        typeof document !== "undefined" &&
        document.visibilityState === "hidden";
      const protectFromSnap =
        lifecycleFlush || hidden || suppressSeekConfirmRef.current;

      let player: YT.Player | null = ytPlayerRef.current;
      if (!isYoutubePlayerAttached(player)) {
        /**
         * iOS can detach the iframe before the background flush runs. The
         * position already sampled still has to reach disk or the next
         * resume keeps an older timestamp.
         */
        if (
          (force || persistLocal || lifecycleFlush) &&
          lastRecordedSecondsRef.current > 0
        ) {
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
            { syncCloud: force || lifecycleFlush, persistLocal: true },
          );
        }
        if (!force || protectFromSnap) return;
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
      const resumeArmed = resumeArmedRef.current;
      const resumeTarget = resumeDesiredRef.current;

      if (resumeArmed && !protectFromSnap) {
        const now = Date.now();
        if (resumeAwayTickRef.current > 0) {
          resumeWatchedAwayMsRef.current += Math.min(
            2_000,
            now - resumeAwayTickRef.current,
          );
        }
        resumeAwayTickRef.current = now;

        if (
          shouldAbandonFailedResume({
            currentSeconds: currentTime ?? null,
            resumeTargetSeconds: resumeTarget,
            watchedAwayMs: resumeWatchedAwayMsRef.current,
          })
        ) {
          /**
           * Seek never landed and the viewer is watching from another point.
           * Clear the old checkpoint so this session can save fresh progress.
           */
          resumeArmedRef.current = false;
          resumeDesiredRef.current = 0;
          resumeWatchedAwayMsRef.current = 0;
          resumeAwayTickRef.current = 0;
          openStartRef.current = 0;
          lastRecordedSecondsRef.current = -1;
          pendingSampleRef.current = null;
        } else if (
          shouldIgnoreSampleDuringResume({
            currentSeconds: currentTime ?? null,
            resumeTargetSeconds: resumeTarget,
          })
        ) {
          return;
        } else if (
          currentTime != null &&
          Math.abs(currentTime - resumeTarget) <= RESUME_MATCH_SECONDS
        ) {
          resumeArmedRef.current = false;
          resumeDesiredRef.current = 0;
          resumeWatchedAwayMsRef.current = 0;
          resumeAwayTickRef.current = 0;
          openStartRef.current = Math.floor(resumeTarget);
          if (lastRecordedSecondsRef.current < resumeTarget) {
            lastRecordedSecondsRef.current = Math.floor(resumeTarget);
          }
        }
      }

      const decision = decidePlaybackSample({
        currentSeconds: currentTime ?? null,
        lastAcceptedSeconds: lastRecordedSecondsRef.current,
        openStartSeconds: openStartRef.current,
        pending: pendingSampleRef.current,
        lifecycleFlush: protectFromSnap,
      });

      pendingSampleRef.current = decision.pending;
      if (decision.acceptSeconds == null) return;

      const currentSeconds = decision.acceptSeconds;
      const durationSeconds = durationForProgress(
        readPlayerDuration(player),
        currentSeconds,
      );
      const completed =
        durationSeconds == null
          ? undefined
          : isNearlyCompleteWatch(durationSeconds, currentSeconds);

      if (
        !force &&
        !syncCloud &&
        !persistLocal &&
        !lifecycleFlush &&
        Math.abs(currentSeconds - lastRecordedSecondsRef.current) < 1
      ) {
        return;
      }

      lastRecordedSecondsRef.current = currentSeconds;
      const sinceCloud = Math.abs(
        currentSeconds - lastCloudWriteSecondsRef.current,
      );
      const writeCloud =
        syncCloud ||
        lifecycleFlush ||
        lastCloudWriteSecondsRef.current < 0 ||
        sinceCloud >= 10;
      if (writeCloud) lastCloudWriteSecondsRef.current = currentSeconds;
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
          syncCloud: writeCloud,
          deferDisk,
          persistLocal:
            persistLocal || decision.seekLanded || lifecycleFlush || writeCloud,
        },
      );
    },
    [canPersistLibrary, channelName, thumbnailUrl, title, upsertWatchProgress, videoId],
  );

  recordProgressRef.current = recordProgress;

  const armResume = useCallback((target: number) => {
    resumeCancelRef.current?.();
    resumeCancelRef.current = null;
    resumeWatchedAwayMsRef.current = 0;
    resumeAwayTickRef.current = 0;
    if (target <= 1) {
      resumeArmedRef.current = false;
      resumeDesiredRef.current = 0;
      return;
    }
    /**
     * Do not seed lastRecorded with the desired seek. That froze progress at
     * the old checkpoint whenever the seek failed and the viewer watched from
     * the beginning instead.
     */
    resumeDesiredRef.current = target;
    resumeArmedRef.current = true;
    const player = ytPlayerRef.current;
    if (!isYoutubePlayerAttached(player)) return;
    const current = readPlayerCurrentTime(player);
    if (current != null && current > target + RESUME_MATCH_SECONDS) {
      resumeArmedRef.current = false;
      resumeDesiredRef.current = 0;
      return;
    }
    if (
      current != null &&
      Math.abs(current - target) <= RESUME_MATCH_SECONDS
    ) {
      resumeArmedRef.current = false;
      resumeDesiredRef.current = 0;
      if (lastRecordedSecondsRef.current < target) {
        lastRecordedSecondsRef.current = target;
      }
      return;
    }
    resumeCancelRef.current = scheduleOpenResume(player, target, (landed) => {
      if (landed) {
        openStartRef.current = target;
        if (lastRecordedSecondsRef.current < target) {
          lastRecordedSecondsRef.current = target;
        }
      } else {
        openStartRef.current = 0;
      }
      resumeArmedRef.current = false;
      resumeDesiredRef.current = 0;
      resumeWatchedAwayMsRef.current = 0;
      resumeAwayTickRef.current = 0;
    });
  }, []);

  const stopPlayer = useCallback(() => {
    suppressSeekConfirmRef.current = true;
    void recordProgressRef.current({
      force: true,
      syncCloud: true,
      lifecycleFlush: true,
    });
    stopLiteYoutubePlayer(ytPlayerRef.current);
    playingRef.current = false;
  }, []);

  const releasePlayer = useCallback(() => {
    releaseLiteYoutubePlayer(ytPlayerRef.current);
    ytPlayerRef.current = null;
    playerApiReadyRef.current = false;
    playingRef.current = false;
    onPlayerApiReady?.(false);
  }, [onPlayerApiReady]);

  useEffect(() => {
    const unregister = registerWatchPlayerStop(stopPlayer);
    return () => {
      unregister();
      releasePlayer();
    };
  }, [stopPlayer, releasePlayer]);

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

    const seekConfirmTimers: number[] = [];
    const confirmSeekAfterClockMoves = () => {
      if (suppressSeekConfirmRef.current) return;
      if (document.visibilityState === "hidden") return;
      /**
       * The clock is still on the pre-seek time for a moment. Read again
       * after it moves so a scrub, including a rewind, is the time we keep.
       */
      for (const delay of [400, 1000]) {
        seekConfirmTimers.push(
          window.setTimeout(() => {
            if (suppressSeekConfirmRef.current) return;
            if (document.visibilityState === "hidden") return;
            void recordProgressRef.current({
              force: true,
              syncCloud: true,
              persistLocal: true,
            });
          }, delay),
        );
      }
    };

    const onStateChange = (event: YT.OnStateChangeEvent) => {
      const player = attachedPlayer;
      if (!isYoutubePlayerAttached(player)) return;
      const state = event.data;
      forceCaptionsOff(player);
      if (
        suppressSeekConfirmRef.current &&
        state !== YT.PlayerState.PLAYING
      ) {
        playingRef.current = false;
        if (
          state === YT.PlayerState.PAUSED ||
          state === YT.PlayerState.ENDED
        ) {
          void recordProgressRef.current({
            force: true,
            syncCloud: true,
            lifecycleFlush: true,
          });
        }
        return;
      }
      if (state === YT.PlayerState.BUFFERING) {
        playingRef.current = false;
        confirmSeekAfterClockMoves();
        return;
      }
      if (state === YT.PlayerState.PLAYING) {
        if (holdPause) {
          holdPause = false;
          const saved = lastRecordedSecondsRef.current;
          const current = readPlayerCurrentTime(player);
          if (saved > 15 && (current == null || Math.abs(current - saved) > 8)) {
            try {
              player.seekTo(saved, true);
            } catch {
              /* not ready */
            }
            resumeArmedRef.current = true;
          }
          try {
            player.pauseVideo();
          } catch {
            /* not ready */
          }
          playingRef.current = false;
          return;
        }
        if (suppressSeekConfirmRef.current) {
          const saved = lastRecordedSecondsRef.current;
          const current = readPlayerCurrentTime(player);
          if (saved > 15 && (current == null || current < 5)) {
            try {
              player.seekTo(saved, true);
            } catch {
              /* not ready */
            }
            resumeArmedRef.current = true;
          }
        }
        suppressSeekConfirmRef.current = false;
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
        confirmSeekAfterClockMoves();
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
        armResume(resumeTargetRef.current);
        player.addEventListener("onStateChange", onStateChange);
        return;
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(clearHoldPause);
      for (const timer of seekConfirmTimers) window.clearTimeout(timer);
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
  }, [armResume, ready, videoId, playerGeneration, onPlayerApiReady]);

  useEffect(() => {
    if (!ready || !playerApiReadyRef.current) return;
    armResume(resumeTarget);
    return () => {
      resumeCancelRef.current?.();
      resumeCancelRef.current = null;
      resumeArmedRef.current = false;
      resumeDesiredRef.current = 0;
      resumeWatchedAwayMsRef.current = 0;
      resumeAwayTickRef.current = 0;
    };
  }, [armResume, ready, resumeTarget, playerGeneration]);

  useEffect(() => {
    if (!ready || !canPersistLibrary) return;

    const sampleClock = (opts?: {
      syncCloud?: boolean;
      deferDisk?: boolean;
      persistLocal?: boolean;
    }) => {
      if (!playerApiReadyRef.current) return;
      /**
       * Read the clock even when the player never reports PLAYING. On a phone
       * that state often stays buffering, and gating on it froze progress at
       * the last checkpoint that had been saved.
       */
      void recordProgressRef.current(opts);
    };

    const sampleInterval = window.setInterval(() => {
      sampleClock();
    }, PROGRESS_SAMPLE_INTERVAL_MS);

    const localInterval = window.setInterval(() => {
      sampleClock({ persistLocal: true });
    }, 5_000);

    const persistInterval = window.setInterval(() => {
      sampleClock({ syncCloud: true, persistLocal: true });
    }, SIGNED_IN_CLOUD_SYNC_INTERVAL_MS);

    const flush = () => {
      if (!playerApiReadyRef.current) return;
      void recordProgressRef.current({
        force: true,
        syncCloud: true,
        lifecycleFlush: true,
      });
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

    /**
     * Coming back to the app often leaves the same player sitting on the
     * opening frame. Put it back on the last real position once.
     */
    let restoreTimers: number[] = [];
    const clearRestore = () => {
      for (const timer of restoreTimers) window.clearTimeout(timer);
      restoreTimers = [];
    };
    const restoreSnappedPlayhead = () => {
      if (document.visibilityState !== "visible") return;
      if (suppressSeekConfirmRef.current) return;
      const player = ytPlayerRef.current;
      if (!isYoutubePlayerAttached(player)) return;
      const saved = lastRecordedSecondsRef.current;
      const current = readPlayerCurrentTime(player);
      if (current == null || saved <= 15) return;
      const open = openStartRef.current;
      const snapped = current < 5 || Math.abs(current - open) <= 3;
      if (!snapped || saved - current <= 15) return;
      resumeArmedRef.current = true;
      try {
        player.seekTo(saved, true);
      } catch {
        /* not ready */
      }
      if (userPausedRef.current) {
        try {
          player.pauseVideo();
        } catch {
          /* not ready */
        }
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        clearRestore();
        flush();
        return;
      }
      restoreSnappedPlayhead();
      for (const delay of [400, 1200]) {
        restoreTimers.push(window.setTimeout(restoreSnappedPlayhead, delay));
      }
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
      clearRestore();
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
