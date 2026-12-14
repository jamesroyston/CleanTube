/**
 * Decide which playhead reading is safe to store.
 *
 * Normal playback moves a second at a time. A scrub is a jump that stays put
 * on the next read. Leaving the app or tearing the player down often reports
 * 0 or the timestamp the video opened at; those readings must not replace a
 * later position. A real clock on the way out (playback kept going, or a
 * scrub that already landed) is kept.
 */

const BIG_JUMP_SECONDS = 15;
const OPEN_SNAP_TOLERANCE_SECONDS = 3;
/** Clock is already at the resume point. A seek here only rebuffers. */
export const RESUME_MATCH_SECONDS = 8;

export type PlaybackSample = {
  seconds: number;
};

export type PlaybackSampleInput = {
  /** Player clock, or null when it could not be read. */
  currentSeconds: number | null;
  /** Last position stored for this playback, or -1 before the first one. */
  lastAcceptedSeconds: number;
  /** Timestamp the player was opened at. Background snaps return here. */
  openStartSeconds: number;
  /** A big jump seen on an earlier read, waiting to see if it stays. */
  pending: PlaybackSample | null;
  /**
   * Pause, hide, page hide, freeze, stop, or unmount. The clock may be the
   * real playhead, or it may have snapped back.
   */
  lifecycleFlush: boolean;
};

export type PlaybackSampleDecision = {
  /** Seconds to store. Null keeps the last accepted position. */
  acceptSeconds: number | null;
  pending: PlaybackSample | null;
  /** The stored time moved by more than a couple of seconds (a scrub). */
  seekLanded: boolean;
};

export function decidePlaybackSample(
  input: PlaybackSampleInput,
): PlaybackSampleDecision {
  const last = input.lastAcceptedSeconds;
  const pending = input.pending;

  if (input.currentSeconds == null || !Number.isFinite(input.currentSeconds)) {
    if (input.lifecycleFlush && last > 0) {
      return { acceptSeconds: last, pending: null, seekLanded: false };
    }
    return { acceptSeconds: null, pending, seekLanded: false };
  }

  const seconds = Math.max(0, Math.floor(input.currentSeconds));

  // A torn-down player reports 0. That is not a seek to the start.
  if (seconds === 0 && last > 0) {
    return { acceptSeconds: last, pending: null, seekLanded: false };
  }

  if (last < 0) {
    return seconds > 0
      ? { acceptSeconds: seconds, pending: null, seekLanded: false }
      : { acceptSeconds: null, pending: null, seekLanded: false };
  }

  const jump = Math.abs(seconds - last);
  const open = Math.max(0, Math.floor(input.openStartSeconds));
  const snappedToOpen =
    last > open + BIG_JUMP_SECONDS &&
    Math.abs(seconds - open) <= OPEN_SNAP_TOLERANCE_SECONDS;
  const pendingConfirms =
    pending != null && Math.abs(pending.seconds - seconds) <= 2;

  if (input.lifecycleFlush) {
    // Hide and teardown snap back to the open timestamp. A scrub that already
    // showed up in a prior read, or any other clock, is where they left off.
    if (snappedToOpen && !pendingConfirms) {
      return { acceptSeconds: last, pending: null, seekLanded: false };
    }
    return {
      acceptSeconds: seconds,
      pending: null,
      seekLanded: jump > 2,
    };
  }

  if (jump <= BIG_JUMP_SECONDS) {
    return { acceptSeconds: seconds, pending: null, seekLanded: jump > 2 };
  }

  if (pendingConfirms) {
    return { acceptSeconds: seconds, pending: null, seekLanded: true };
  }

  return { acceptSeconds: null, pending: { seconds }, seekLanded: false };
}

/**
 * Ignore a duration that cannot describe this position. Teardown sometimes
 * reports a duration at or behind the playhead and would mark the video
 * finished, which drops it off resume.
 */
export function durationForProgress(
  reported: number | null | undefined,
  positionSeconds: number,
): number | undefined {
  if (reported == null || !Number.isFinite(reported)) return undefined;
  const duration = Math.floor(reported);
  if (duration <= 0) return undefined;
  if (positionSeconds > 0 && duration + 1 < positionSeconds) return undefined;
  return duration;
}

/**
 * A resume seek is outstanding. Readings near the opening frame are noise.
 * Readings that stay elsewhere mean the seek failed and this watch is the
 * new progress trail.
 */
export function shouldIgnoreSampleDuringResume(input: {
  currentSeconds: number | null;
  resumeTargetSeconds: number;
}): boolean {
  const target = input.resumeTargetSeconds;
  if (target <= 1) return false;
  if (input.currentSeconds == null || !Number.isFinite(input.currentSeconds)) {
    return true;
  }
  const seconds = Math.max(0, Math.floor(input.currentSeconds));
  if (Math.abs(seconds - target) <= RESUME_MATCH_SECONDS) return false;
  if (seconds < RESUME_MATCH_SECONDS) return true;
  return false;
}

/**
 * Resume never landed and the clock has been watching from somewhere else.
 * Drop the old checkpoint and follow this playback.
 */
export function shouldAbandonFailedResume(input: {
  currentSeconds: number | null;
  resumeTargetSeconds: number;
  watchedAwayMs: number;
}): boolean {
  const target = input.resumeTargetSeconds;
  if (target <= 1) return false;
  if (input.currentSeconds == null || !Number.isFinite(input.currentSeconds)) {
    return false;
  }
  const seconds = Math.max(0, Math.floor(input.currentSeconds));
  if (Math.abs(seconds - target) <= RESUME_MATCH_SECONDS) return false;
  if (seconds < RESUME_MATCH_SECONDS) return false;
  return input.watchedAwayMs >= 1_500;
}
