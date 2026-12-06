import { getInnertube } from "@/lib/youtubeiClient";
import { preferredYoutubeThumbnailPath } from "@/lib/serializeVideo";
import { cleanYtText } from "@/lib/youtubeiAdapters";
import { isValidYoutubeChannelId, isValidYoutubeVideoId } from "@/lib/youtubeUrl";

export type ShortsQueueItem = {
  id: string;
  title: string;
  channelName: string;
  channelId?: string;
  thumbnailUrl: string;
};

export type ShortsSequencePage = {
  current: ShortsQueueItem | null;
  videos: ShortsQueueItem[];
  continuation?: string;
};

const VIDEO_CURSOR_PREFIX = "video:";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function videoIdFromEndpoint(endpoint: unknown): string | null {
  const record = asRecord(endpoint);
  if (!record) return null;
  const payload = asRecord(record.payload);
  const reel = payload ? asRecord(payload.reelWatchEndpoint) : null;
  const candidates = [
    payload?.videoId,
    payload?.video_id,
    reel?.videoId,
    record.videoId,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && isValidYoutubeVideoId(candidate)) {
      return candidate;
    }
  }
  return null;
}

function queueItem(
  id: string,
  title?: string,
  channelName?: string,
  channelId?: string,
): ShortsQueueItem {
  return {
    id,
    title: title?.trim() || "Short",
    channelName: channelName?.trim() || "Unknown channel",
    channelId:
      channelId && isValidYoutubeChannelId(channelId) ? channelId : undefined,
    thumbnailUrl: preferredYoutubeThumbnailPath(id),
  };
}

function readableText(value: unknown): string | undefined {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || trimmed === "[object Object]") return undefined;
    return trimmed;
  }
  const record = asRecord(value);
  if (!record) return undefined;
  return (
    readableText(record.text) ||
    readableText(record.simpleText) ||
    readableText(record.content) ||
    readableText(record.label)
  );
}

function detailsFromEndpoint(endpoint: unknown): {
  title?: string;
  channelName?: string;
} {
  const record = asRecord(endpoint);
  if (!record) return {};
  const payload = asRecord(record.payload);
  const overlay = asRecord(record.overlay_metadata) ?? asRecord(payload?.overlay);
  return {
    title:
      readableText(overlay?.primary_text) ||
      readableText(record.title) ||
      readableText(record.headline) ||
      readableText(record.accessibility_text),
    channelName:
      readableText(overlay?.secondary_text) ||
      readableText(record.author) ||
      readableText(record.channel_name),
  };
}

function itemsFromEndpoints(
  endpoints: readonly unknown[] | undefined,
  excludeId?: string,
): ShortsQueueItem[] {
  const out: ShortsQueueItem[] = [];
  const seen = new Set<string>();
  if (excludeId) seen.add(excludeId);
  for (const endpoint of endpoints ?? []) {
    const id = videoIdFromEndpoint(endpoint);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const details = detailsFromEndpoint(endpoint);
    out.push(queueItem(id, details.title, details.channelName));
  }
  return out;
}

function needsTitle(item: ShortsQueueItem): boolean {
  const title = item.title.trim();
  return !title || title === "Short";
}

/** Reel sequence entries are often ids only. oEmbed fills the title and channel. */
async function enrichShortItems(
  items: ShortsQueueItem[],
): Promise<ShortsQueueItem[]> {
  const missing = items.filter(needsTitle);
  if (missing.length === 0) return items;
  const found = new Map<string, { title?: string; channelName?: string }>();
  await Promise.all(
    missing.slice(0, 16).map(async (item) => {
      try {
        const url = new URL("https://www.youtube.com/oembed");
        url.searchParams.set(
          "url",
          `https://www.youtube.com/shorts/${item.id}`,
        );
        url.searchParams.set("format", "json");
        const response = await fetch(url, {
          signal: AbortSignal.timeout(4000),
        });
        if (!response.ok) return;
        const data = (await response.json()) as {
          title?: unknown;
          author_name?: unknown;
        };
        const title = readableText(data.title);
        const channelName = readableText(data.author_name);
        if (title || channelName) found.set(item.id, { title, channelName });
      } catch {
        /* leave the placeholder */
      }
    }),
  );
  if (found.size === 0) return items;
  return items.map((item) => {
    const extra = found.get(item.id);
    if (!extra) return item;
    return {
      ...item,
      title: extra.title || item.title,
      channelName:
        extra.channelName && item.channelName === "Unknown channel"
          ? extra.channelName
          : item.channelName,
    };
  });
}

function continuationFromEndpoint(node: unknown): string | undefined {
  const record = asRecord(node);
  if (!record) return undefined;
  if (typeof record.token === "string" && record.token.trim()) {
    return record.token.trim();
  }
  const payload = asRecord(record.payload);
  if (typeof payload?.token === "string" && payload.token.trim()) {
    return payload.token.trim();
  }
  if (
    typeof payload?.sequenceParams === "string" &&
    payload.sequenceParams.trim()
  ) {
    return payload.sequenceParams.trim();
  }
  return undefined;
}

type ShortFormLike = {
  basic_info?: {
    title?: string;
    author?: string;
    channel_id?: string;
    channel?: { id?: string; name?: string } | null;
  };
  watch_next_feed?: unknown[];
  wn_has_continuation?: boolean;
  getWatchNextContinuation?: () => Promise<ShortFormLike>;
};

function currentFromInfo(info: ShortFormLike, videoId: string): ShortsQueueItem {
  const basic = info.basic_info;
  return queueItem(
    videoId,
    cleanYtText(basic?.title),
    cleanYtText(basic?.channel?.name) || cleanYtText(basic?.author),
    basic?.channel?.id || basic?.channel_id,
  );
}

function cursorFor(videos: ShortsQueueItem[]): string | undefined {
  const last = videos[videos.length - 1];
  return last ? `${VIDEO_CURSOR_PREFIX}${last.id}` : undefined;
}

async function sequenceFromVideo(videoId: string): Promise<ShortsSequencePage> {
  const yt = await getInnertube();
  const info = (await yt.getShortsVideoInfo(videoId)) as ShortFormLike;
  let endpoints = [...(info.watch_next_feed ?? [])];
  if (info.wn_has_continuation && info.getWatchNextContinuation) {
    try {
      const continued = await info.getWatchNextContinuation();
      if (continued.watch_next_feed?.length) {
        endpoints = endpoints.concat(continued.watch_next_feed);
      }
    } catch {
      /* The first reel page is still usable. */
    }
  }
  const videos = await enrichShortItems(itemsFromEndpoints(endpoints, videoId));
  return {
    current: currentFromInfo(info, videoId),
    videos,
    continuation: cursorFor(videos),
  };
}

async function sequenceFromToken(token: string): Promise<ShortsSequencePage> {
  const yt = await getInnertube();
  const response = await yt.actions.execute("/reel/reel_watch_sequence", {
    sequenceParams: token,
    parse: true,
  });
  const videos = await enrichShortItems(itemsFromEndpoints(response.entries));
  const continuation =
    continuationFromEndpoint(response.continuation_endpoint) ??
    cursorFor(videos);
  return {
    current: null,
    videos,
    continuation: videos.length > 0 ? continuation : undefined,
  };
}

/**
 * Next shorts from YouTube's reel sequence.
 * A `video:` continuation restarts the sequence at that short. Any other token
 * is a raw `/reel/reel_watch_sequence` cursor.
 */
export async function getShortsReelSequence(input: {
  videoId: string;
  continuation?: string;
}): Promise<ShortsSequencePage> {
  const continuation = input.continuation?.trim();
  if (continuation?.startsWith(VIDEO_CURSOR_PREFIX)) {
    const seed = continuation.slice(VIDEO_CURSOR_PREFIX.length);
    if (!isValidYoutubeVideoId(seed)) return { current: null, videos: [] };
    return sequenceFromVideo(seed);
  }
  if (continuation) {
    try {
      return await sequenceFromToken(continuation);
    } catch {
      if (isValidYoutubeVideoId(input.videoId)) {
        return sequenceFromVideo(input.videoId);
      }
      return { current: null, videos: [] };
    }
  }
  if (!isValidYoutubeVideoId(input.videoId)) {
    return { current: null, videos: [] };
  }
  return sequenceFromVideo(input.videoId);
}
