import type { SavedChannel } from "@/types/savedChannel";
import { effectiveSavedChannelKind } from "@/types/savedChannel";
import type { WatchProgressEntry } from "@/types/watchProgress";

function normalizeText(value: string | undefined): string | undefined {
  const trimmed = value?.trim().toLowerCase();
  return trimmed || undefined;
}

function normalizeUrl(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  try {
    const url = new URL(trimmed);
    url.hash = "";
    return url.toString().replace(/\/$/, "").toLowerCase();
  } catch {
    return trimmed.replace(/\/$/, "").toLowerCase();
  }
}

function savedChannelCanonicalAliasKeys(channel: SavedChannel): string[] {
  const kind = effectiveSavedChannelKind(channel);
  const kindNs = kind === "pinned_search" ? "pin:" : "ch:";
  const aliases = new Set<string>();
  const channelId = normalizeText(channel.channelId);
  const channelUrl = normalizeUrl(channel.channelUrl);
  const searchQuery = normalizeText(channel.searchQuery);

  if (channelId) aliases.add(`${kindNs}id:${channelId}`);
  if (channelUrl) aliases.add(`${kindNs}url:${channelUrl}`);
  if (searchQuery) aliases.add(`${kindNs}query:${searchQuery}`);

  return Array.from(aliases);
}

function hasBetterChannelName(channel: SavedChannel): boolean {
  return (
    Boolean(channel.name.trim()) &&
    normalizeText(channel.name) !== normalizeText(channel.searchQuery)
  );
}

function mergeSavedChannel(
  existing: SavedChannel,
  incoming: SavedChannel,
): SavedChannel {
  const preferredName = hasBetterChannelName(existing)
    ? existing.name
    : hasBetterChannelName(incoming)
      ? incoming.name
      : existing.name || incoming.name;

  const merged: SavedChannel = {
    id: existing.id || incoming.id,
    name: preferredName,
    channelId: existing.channelId ?? incoming.channelId,
    channelUrl: existing.channelUrl ?? incoming.channelUrl,
    thumbnailUrl: existing.thumbnailUrl ?? incoming.thumbnailUrl,
    searchQuery: existing.searchQuery || incoming.searchQuery,
    entryKind: existing.entryKind ?? incoming.entryKind,
  };
  merged.entryKind =
    merged.entryKind ??
    effectiveSavedChannelKind({
      channelId: merged.channelId,
      channelUrl: merged.channelUrl,
      thumbnailUrl: merged.thumbnailUrl,
    });
  return merged;
}

/** Dedupe saved channels by canonical aliases (client-side list hygiene). */
export function mergeSavedChannels(
  localChannels: SavedChannel[],
  remoteChannels: SavedChannel[],
): SavedChannel[] {
  const merged: SavedChannel[] = [];
  const aliasToIndex = new Map<string, number>();

  for (const channel of [...remoteChannels, ...localChannels]) {
    const aliases = savedChannelCanonicalAliasKeys(channel);
    const matchingIndexes = Array.from(
      new Set(
        aliases
          .map((alias) => aliasToIndex.get(alias))
          .filter((index): index is number => index != null),
      ),
    ).sort((a, b) => a - b);

    if (matchingIndexes.length === 0) {
      const nextIndex = merged.length;
      merged.push(channel);
      for (const alias of aliases) aliasToIndex.set(alias, nextIndex);
      continue;
    }

    const targetIndex = matchingIndexes[0];
    let nextChannel = mergeSavedChannel(merged[targetIndex], channel);

    for (const duplicateIndex of matchingIndexes.slice(1).reverse()) {
      nextChannel = mergeSavedChannel(nextChannel, merged[duplicateIndex]);
      merged.splice(duplicateIndex, 1);
    }

    merged[targetIndex] = nextChannel;
    aliasToIndex.clear();
    for (const [index, entry] of merged.entries()) {
      for (const alias of savedChannelCanonicalAliasKeys(entry)) {
        aliasToIndex.set(alias, index);
      }
    }
  }

  return merged;
}

/** Steady playback should only move the saved playhead about one sample at a time. */
const STEADY_FORWARD_SLACK_SEC = 3;
const STEADY_BACKWARD_SLACK_SEC = 1;
/** A real seek shows up as two nearby reads, not a single spike. */
const CONFIRMED_JUMP_SLACK_SEC = 3;
/** Same-turn double reads (1s sample + 15s flush) must not confirm each other. */
const CONFIRMED_JUMP_MIN_AGE_MS = 400;

export type PendingPlaybackJump = {
  seconds: number;
  atMs: number;
};

/**
 * Decide whether a player time read should move saved progress.
 *
 * `getCurrentTime()` can briefly report a position several seconds off (stale
 * value after a seek, or a one-off spike). Taking that read — especially with
 * a monotonic max — makes the next resume or player rebuild jump the video.
 * A discontinuity just after buffering is trusted. Otherwise a jump is stored
 * only after a later read is still at that new position. Playback keeps moving,
 * so that later read may be a few seconds further along; resetting the wait on
 * every sample would leave progress stuck at the previous resume point.
 */
export function shouldAcceptPlaybackSample(
  lastSeconds: number,
  reportedSeconds: number,
  pending: PendingPlaybackJump | null,
  acceptDiscontinuity: boolean,
  nowMs: number,
): { accept: boolean; pending: PendingPlaybackJump | null } {
  if (acceptDiscontinuity || lastSeconds < 0) {
    return { accept: true, pending: null };
  }
  const delta = reportedSeconds - lastSeconds;
  if (
    delta <= STEADY_FORWARD_SLACK_SEC &&
    delta >= -STEADY_BACKWARD_SLACK_SEC
  ) {
    return { accept: true, pending: null };
  }

  const pendingAge = pending != null ? nowMs - pending.atMs : 0;
  const pendingSettled =
    pending != null && pendingAge >= CONFIRMED_JUMP_MIN_AGE_MS;
  const pendingAgrees =
    pending != null &&
    pendingSettled &&
    Math.abs(reportedSeconds - pending.seconds) <= CONFIRMED_JUMP_SLACK_SEC;
  /**
   * After a real seek the playhead does not sit still. A later sample that is
   * still near that jump, or further ahead, is the position to keep. A spike
   * that falls back is handled by the steady-playback check above.
   */
  const pendingHeldForward =
    pending != null &&
    pendingSettled &&
    pending.seconds > lastSeconds &&
    reportedSeconds >= pending.seconds - STEADY_BACKWARD_SLACK_SEC;

  if (pendingAgrees || pendingHeldForward) {
    return { accept: true, pending: null };
  }

  const sameDirection =
    pending != null &&
    Math.sign(pending.seconds - lastSeconds) === Math.sign(delta);
  return {
    accept: false,
    pending: {
      seconds: reportedSeconds,
      atMs: sameDirection ? pending.atMs : nowMs,
    },
  };
}

export function deriveResumeSeconds(
  progress: WatchProgressEntry | undefined,
  watchLaterStartSeconds: number | undefined,
): number | undefined {
  if (
    progress &&
    !progress.completed &&
    progress.lastPositionSeconds > 0
  ) {
    return progress.lastPositionSeconds;
  }
  if (
    watchLaterStartSeconds != null &&
    Number.isFinite(watchLaterStartSeconds) &&
    watchLaterStartSeconds > 0
  ) {
    return Math.floor(watchLaterStartSeconds);
  }
  return undefined;
}

export function isInProgress(entry: WatchProgressEntry): boolean {
  return !entry.completed && entry.lastPositionSeconds > 0;
}

/** True when the user has meaningfully reached the end (avoids marking short clips complete at t=0). */
export function isNearlyCompleteWatch(
  durationSeconds: number | undefined,
  currentSeconds: number,
): boolean {
  if (durationSeconds == null || durationSeconds <= 0 || currentSeconds <= 0) {
    return false;
  }
  const remaining = durationSeconds - currentSeconds;
  if (remaining > 30) return false;
  const minWatched = Math.max(3, Math.floor(durationSeconds * 0.1));
  return currentSeconds >= minWatched;
}

/** Idle time before a partial watch drops off Continue watching. */
export const IN_PROGRESS_CONTINUE_WATCHING_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

export function isStaleInProgress(
  entry: WatchProgressEntry,
  maxAgeMs: number = IN_PROGRESS_CONTINUE_WATCHING_MAX_AGE_MS,
): boolean {
  if (!isInProgress(entry)) return false;
  const watchedAt = Date.parse(entry.lastWatchedAt);
  if (!Number.isFinite(watchedAt)) return true;
  return Date.now() - watchedAt > maxAgeMs;
}

/** Partial watch still eligible for Continue watching (first-time only, not rewatch). */
export function isFreshInProgress(
  entry: WatchProgressEntry,
  maxAgeMs: number = IN_PROGRESS_CONTINUE_WATCHING_MAX_AGE_MS,
): boolean {
  return (
    isInProgress(entry) &&
    !isStaleInProgress(entry, maxAgeMs) &&
    !isRewatching(entry)
  );
}

export function sortWatchProgressByRecency(
  entries: WatchProgressEntry[],
): WatchProgressEntry[] {
  return [...entries].sort((a, b) => {
    const tb = Date.parse(b.lastWatchedAt);
    const ta = Date.parse(a.lastWatchedAt);
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
  });
}

/** User finished this video before and is watching again (not yet re-completed). */
export function isRewatching(entry: WatchProgressEntry | undefined): boolean {
  if (!entry || entry.completed) return false;
  return entry.everCompleted === true;
}
