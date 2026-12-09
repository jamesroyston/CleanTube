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
import { isAppShellExperience } from "@/lib/appShellNavigation";
import {
  isNearlyCompleteWatch,
  shouldAcceptPlaybackSample,
} from "@/lib/cloudLibrary/sync";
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
import { MOBILE_LANDSCAPE } from "@/lib/mobileLandscape";
import { MOBILE_PORTRAIT } from "@/lib/watchLayoutSx";

import "lite-youtube-embed/src/lite-yt-embed.css";

const PROGRESS_SAMPLE_INTERVAL_MS = 1_000;
/** Default 15s; see docs/decisions/watch-progress-persistence.md (Hobby may use 30s). */
const SIGNED_IN_CLOUD_SYNC_INTERVAL_MS = 15_000;
/**
 * After BUFFERING, `getCurrentTime()` stays on the pre-seek clock for a
 * moment. Sampling in that window stores a bad playhead and makes playback
 * stutter, then skip, when that time is resumed or sought.
 */
const POST_BUFFER_SAMPLE_DELAY_MS = 1_500;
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
  const [resumeSeconds, setResumeSeconds] = useState<number | undefined>(
    undefined,
  );
  const resumeSecondsRef = useRef<number | undefined>(undefined);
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
  /** Jump that still needs a later agreeing read before it is saved. */
  const pendingJumpRef = useRef<{ seconds: number; atMs: number } | null>(
    null,
  );
  /** Seek / scrub just finished; the next accepted sample may move backward. */
  const acceptDiscontinuityRef = useRef(false);
  /** Ignore playhead reads until this timestamp (ms). */
  const postBufferUntilRef = useRef(0);
  const playingRef = useRef(false);
  /** User explicitly paused; do not resume on tab return or player remount. */
  const userPausedRef = useRef(false);
  /** App was backgrounded. The pause that follows is the OS, not the user. */
  const pausedForHideRef = useRef(false);
  /** Resume playback when the app becomes visible again. */
  const resumeOnShowRef = useRef(false);
  /** Ignore the pause event iOS delivers just after returning to the app. */
  const ignorePauseUntilRef = useRef(0);
  const recordProgressRef = useRef<
    (opts?: {
      force?: boolean;
      syncCloud?: boolean;
      deferDisk?: boolean;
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
    pendingJumpRef.current = null;
    acceptDiscontinuityRef.current = false;
    postBufferUntilRef.current = 0;
    resumeSecondsRef.current = undefined;
    attachFailRef.current = 0;
    setResumeSeconds(undefined);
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
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
      window.removeEventListener("orientationchange", scheduleFit);
    };
  }, [ready, videoId, playerGeneration]);

  const iframeStart =
    resumeSeconds != null && resumeSeconds > 0 ? resumeSeconds : start;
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
    }: {
      force?: boolean;
      syncCloud?: boolean;
      deferDisk?: boolean;
    } = {}) => {
      if (!canPersistLibrary) return;
      const root = shellRef.current;
      if (!root || !playerApiReadyRef.current) return;

      let player: YT.Player | null = ytPlayerRef.current;
      if (!isYoutubePlayerAttached(player)) {
        player = await getAttachedLiteYoutubePlayer(root);
        if (!player) {
          ytPlayerRef.current = null;
          return;
        }
        ytPlayerRef.current = player;
      }

      if (!player) return;

      const currentTime = readPlayerCurrentTime(player);
      if (currentTime == null) {
        // A single failed read is not a dead player. Dropping the ref makes
        // visibility recovery tear down the iframe and seek on the way back.
        return;
      }

      let currentSeconds = Math.max(0, Math.floor(currentTime));
      const lastGood = lastRecordedSecondsRef.current;
      if (force && currentSeconds === 0 && lastGood > 0) {
        currentSeconds = lastGood;
      }

      const decision = shouldAcceptPlaybackSample(
        lastGood,
        currentSeconds,
        pendingJumpRef.current,
        force || acceptDiscontinuityRef.current,
        Date.now(),
      );
      pendingJumpRef.current = decision.pending;
      if (!decision.accept) return;
      acceptDiscontinuityRef.current = false;

      const durationRaw = readPlayerDuration(player);
      const durationSeconds =
        durationRaw != null ? Math.floor(durationRaw) : undefined;
      const completed = isNearlyCompleteWatch(durationSeconds, currentSeconds);

      if (
        !force &&
        !syncCloud &&
        Math.abs(currentSeconds - lastRecordedSecondsRef.current) < 1
      ) {
        return;
      }

      lastRecordedSecondsRef.current = currentSeconds;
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
        { syncCloud, deferDisk },
      );
    },
    [canPersistLibrary, channelName, thumbnailUrl, title, upsertWatchProgress, videoId],
  );

  recordProgressRef.current = recordProgress;

  const stopPlayer = useCallback(() => {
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
    /** Rebuilds call `activate()`, which autoplays. Swallow that one start after a pause. */
    let swallowAutoPlay = userPausedRef.current;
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
        /**
         * Scrubbing and rebuffering both report BUFFERING. Reading the
         * playhead in that window, or on the immediate PLAYING edge, lands
         * while the player is still fetching the new range. That read is
         * often several seconds off, and acting on it makes playback stutter
         * or skip.
         */
        playingRef.current = false;
        postBufferUntilRef.current = Date.now() + POST_BUFFER_SAMPLE_DELAY_MS;
        acceptDiscontinuityRef.current = true;
        return;
      }
      if (state === YT.PlayerState.PLAYING) {
        if (holdPause || swallowAutoPlay) {
          swallowAutoPlay = false;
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
        if (
          document.visibilityState === "hidden" ||
          pausedForHideRef.current ||
          Date.now() < ignorePauseUntilRef.current
        ) {
          return;
        }
        userPausedRef.current = true;
      }
      if (state === YT.PlayerState.PAUSED || state === YT.PlayerState.ENDED) {
        void recordProgressRef.current({
          force: true,
          syncCloud: true,
        });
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
        } else if (
          resumeOnShowRef.current &&
          document.visibilityState === "visible"
        ) {
          try {
            player.playVideo();
          } catch {
            /* not ready */
          }
          resumeOnShowRef.current = false;
          playingRef.current = true;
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
    if (!ready) return;

    const captureResumeSeconds = () => {
      let seconds = lastRecordedSecondsRef.current;
      const player = ytPlayerRef.current;
      if (isYoutubePlayerAttached(player)) {
        const t = readPlayerCurrentTime(player);
        if (t != null && t > 0) seconds = Math.floor(t);
      }
      if (seconds > 0) {
        lastRecordedSecondsRef.current = seconds;
        resumeSecondsRef.current = seconds;
        setResumeSeconds(seconds);
      }
    };

    const flush = () => {
      captureResumeSeconds();
      void recordProgressRef.current({ force: true, syncCloud: true });
    };

    let recoverTimer = 0;
    const resumeAfterShow = () => {
      window.clearTimeout(recoverTimer);
      recoverTimer = window.setTimeout(() => {
        if (document.visibilityState !== "visible") return;
        if (document.fullscreenElement) return;
        const shouldPlay = !userPausedRef.current && resumeOnShowRef.current;
        const player = ytPlayerRef.current;
        if (isYoutubePlayerAttached(player)) {
          const saved = lastRecordedSecondsRef.current;
          const t = readPlayerCurrentTime(player);
          try {
            if (saved > 1 && (t == null || Math.abs(t - saved) > 1.5)) {
              player.seekTo(saved, true);
            }
          } catch {
            /* keep the current frame */
          }
          try {
            if (shouldPlay) {
              player.playVideo();
              playingRef.current = true;
            } else {
              player.pauseVideo();
              playingRef.current = false;
            }
          } catch {
            /* iframe is still in the page; don't replace it with the poster */
          }
          resumeOnShowRef.current = false;
          return;
        }
        if (
          !playerApiReadyRef.current &&
          !isLiteYoutubeElementActivated(shellRef.current)
        ) {
          return;
        }
        /**
         * The iframe is gone. Rebuild at the saved time even when the viewer
         * paused first — otherwise the poster tap starts the video over.
         */
        captureResumeSeconds();
        const captured = resumeSecondsRef.current;
        if (captured != null && captured > 0) {
          setResumeSeconds(captured);
        }
        ytPlayerRef.current = null;
        playerApiReadyRef.current = false;
        onPlayerApiReady?.(false);
        attachFailRef.current = 0;
        setPlayerGeneration((g) => g + 1);
      }, 300);
    };

    const installedApp = isAppShellExperience();

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (installedApp) {
          pausedForHideRef.current = true;
          /** A pause made while the page was visible stays paused. */
          resumeOnShowRef.current = !userPausedRef.current;
        }
        flush();
        return;
      }
      if (!installedApp) return;
      pausedForHideRef.current = false;
      ignorePauseUntilRef.current = Date.now() + 1200;
      resumeAfterShow();
    };

    const onPageHide = () => {
      if (installedApp) {
        pausedForHideRef.current = true;
        if (playingRef.current && !userPausedRef.current) {
          resumeOnShowRef.current = true;
        }
      }
      flush();
    };

    const onPageShow = () => {
      if (!installedApp) return;
      pausedForHideRef.current = false;
      ignorePauseUntilRef.current = Date.now() + 1200;
      resumeAfterShow();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    if (installedApp && "onresume" in document) {
      document.addEventListener("resume", resumeAfterShow);
    }

    return () => {
      window.clearTimeout(recoverTimer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      if (installedApp && "onresume" in document) {
        document.removeEventListener("resume", resumeAfterShow);
      }
    };
  }, [ready, videoId, onPlayerApiReady]);

  useEffect(() => {
    if (!ready || !canPersistLibrary) return;

    const sampleIfSettled = (opts?: {
      syncCloud?: boolean;
      deferDisk?: boolean;
    }) => {
      if (!playingRef.current || !playerApiReadyRef.current) return;
      if (Date.now() < postBufferUntilRef.current) return;
      void recordProgressRef.current(opts);
    };

    const sampleInterval = window.setInterval(() => {
      sampleIfSettled();
    }, PROGRESS_SAMPLE_INTERVAL_MS);

    const persistInterval = window.setInterval(() => {
      sampleIfSettled({ syncCloud: true, deferDisk: true });
    }, SIGNED_IN_CLOUD_SYNC_INTERVAL_MS);

    const flush = () => {
      if (!playerApiReadyRef.current) return;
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
