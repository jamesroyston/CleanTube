import type { YT } from "youtubei.js";

import { canonicalYoutubeThumbnailUrl, preferredYoutubeThumbnailPath } from "@/lib/serializeVideo";
import type { VideoLikeForSummary, WatchVideoDetails } from "@/lib/youtubeTypes";

type Thumbnailish = { url: string };

function collectThumbnailUrls(thumbs: Thumbnailish[] | undefined): string[] {
  if (!thumbs?.length) return [];
  const out: string[] = [];
  for (const t of thumbs) {
    if (!t?.url) continue;
    try {
      const c = canonicalYoutubeThumbnailUrl(t.url);
      if (!out.includes(c)) out.push(c);
    } catch {
      /* skip */
    }
  }
  return out;
}

function durationTextFromFeedEntry(v: {
  duration?: unknown;
}): string {
  const d = v.duration;
  if (
    d &&
    typeof d === "object" &&
    d !== null &&
    "text" in d &&
    typeof (d as { text: unknown }).text === "string"
  ) {
    return (d as { text: string }).text;
  }
  if (
    d &&
    typeof d === "object" &&
    d !== null &&
    typeof (d as { toString?: () => string }).toString === "function"
  ) {
    const s = (d as { toString: () => string }).toString();
    if (s) return s;
  }
  return "—";
}

function isLiveFeedEntry(v: object): boolean {
  return (
    "is_live" in v &&
    (v as { is_live?: boolean }).is_live === true
  );
}

const FEED_VIDEO_ID = /^[a-zA-Z0-9_-]{11}$/;

function textish(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (
    value &&
    typeof value === "object" &&
    typeof (value as { toString?: () => string }).toString === "function"
  ) {
    const s = String((value as { toString: () => string }).toString()).trim();
    return s && s !== "[object Object]" ? s : undefined;
  }
  return undefined;
}

/** youtubei.js emits the literal "N/A" (and similar) for missing string fields. */
const YT_EMPTY_SENTINELS = new Set(["n/a", "null", "undefined"]);

/**
 * Normalizes a youtubei.js text/value, dropping its "N/A"-style sentinels so they
 * never leak into the UI (e.g. a channel name rendering as "N/A").
 */
export function cleanYtText(value: unknown): string | undefined {
  const s = textish(value);
  if (!s) return undefined;
  return YT_EMPTY_SENTINELS.has(s.toLowerCase()) ? undefined : s;
}

/**
 * Strict relative-date / publish-time detector. Intentionally word-boundaried so a
 * channel name or title containing a unit substring (e.g. "Minecraft" -> "min",
 * "...Daily" -> "day") is NOT mistaken for an upload date.
 */
export function isRelativeDateText(value: string): boolean {
  const t = value.trim();
  if (!t) return false;
  return (
    /\bago\b/i.test(t) ||
    /\b(today|yesterday|just now)\b/i.test(t) ||
    /^(streamed|premiered|posted|uploaded)\b/i.test(t) ||
    /\bscheduled\b/i.test(t)
  );
}

function thumbnailUrlsFromLockupContentImage(ci: unknown): string[] {
  if (!ci || typeof ci !== "object") return [];
  const o = ci as Record<string, unknown>;
  if (o.type === "ThumbnailView" && Array.isArray(o.image)) {
    return collectThumbnailUrls(o.image as Thumbnailish[]);
  }
  if (o.type === "CollectionThumbnailView" && o.primary_thumbnail) {
    return thumbnailUrlsFromLockupContentImage(o.primary_thumbnail);
  }
  return [];
}

function durationFromLockupThumbnail(contentImage: unknown): string {
  if (!contentImage || typeof contentImage !== "object") return "—";
  const { overlays } = contentImage as {
    overlays?: unknown[];
  };
  if (!Array.isArray(overlays)) return "—";
  for (const ov of overlays) {
    if (!ov || typeof ov !== "object") continue;
    const kind = (ov as { type?: string }).type;
    if (kind !== "ThumbnailBottomOverlayView") continue;
    const badges = (ov as { badges?: unknown[] }).badges;
    if (!Array.isArray(badges)) continue;
    for (const b of badges) {
      if (!b || typeof b !== "object") continue;
      const t = (b as { text?: string }).text;
      if (typeof t === "string" && /^\d+:\d{2}(:\d{2})?$/.test(t.trim())) {
        return t.trim();
      }
    }
  }
  return "—";
}

function uploadedAtFromLockupMetadata(metadata: unknown): string | undefined {
  if (!metadata || typeof metadata !== "object") return undefined;
  const meta = metadata as Record<string, unknown>;
  const cm = meta.metadata;
  if (!cm || typeof cm !== "object") return undefined;
  const rows = (cm as { metadata_rows?: unknown[] }).metadata_rows;
  for (const row of rows ?? []) {
    if (!row || typeof row !== "object") continue;
    const parts = (row as { metadata_parts?: unknown[] }).metadata_parts;
    for (const part of parts ?? []) {
      if (!part || typeof part !== "object") continue;
      const t = textish((part as { text?: unknown }).text);
      if (t && isRelativeDateText(t)) {
        return t;
      }
    }
  }
  return undefined;
}

/**
 * Rich grid channel tabs expose uploads as {@link LockupView} (not `Video` / `GridVideo`).
 * `Feed#get videos` does not include those nodes; map lockups here.
 */
export function lockupViewVideoToVideoLike(v: unknown): VideoLikeForSummary | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (o.type !== "LockupView") return null;
  const ct = typeof o.content_type === "string" ? o.content_type : "";
  if (ct !== "VIDEO") return null;
  const id = typeof o.content_id === "string" ? o.content_id.trim() : "";
  if (!FEED_VIDEO_ID.test(id)) return null;

  const md = o.metadata as Record<string, unknown> | undefined;
  const title = md ? textish(md.title) : undefined;

  const thumbnailUrls = thumbnailUrlsFromLockupContentImage(o.content_image);
  const durationFormatted = durationFromLockupThumbnail(o.content_image);
  const uploadedAt = md ? uploadedAtFromLockupMetadata(md) : undefined;

  return {
    id,
    title,
    channelName: "Unknown channel",
    durationFormatted,
    uploadedAt,
    live: false,
    kind: "video",
    thumbnailUrls,
  };
}

function extractVideoIdFromChannelFeedNode(
  node: unknown,
  depth = 0,
  seen: WeakSet<object> | null = null,
): string | null {
  if (node == null || depth > 8) return null;

  if (typeof node === "string") {
    return FEED_VIDEO_ID.test(node) ? node : null;
  }
  if (typeof node !== "object") return null;

  const obj = node as object;
  const tracker = seen ?? new WeakSet<object>();
  if (tracker.has(obj)) return null;
  tracker.add(obj);

  const o = node as Record<string, unknown>;
  if (typeof o.id === "string" && FEED_VIDEO_ID.test(o.id)) return o.id;
  if (typeof o.video_id === "string" && FEED_VIDEO_ID.test(o.video_id)) {
    return o.video_id;
  }

  const basic = o.basic_info;
  if (basic && typeof basic === "object") {
    const bi = basic as Record<string, unknown>;
    if (typeof bi.id === "string" && FEED_VIDEO_ID.test(bi.id)) return bi.id;
  }

  for (const v of Object.values(o)) {
    if (!v || typeof v !== "object") continue;
    const rec = v as Record<string, unknown>;
    if (typeof rec.videoId === "string" && FEED_VIDEO_ID.test(rec.videoId)) {
      return rec.videoId;
    }
    const we = rec.watchEndpoint;
    if (we && typeof we === "object") {
      const vid = (we as { videoId?: string }).videoId;
      if (typeof vid === "string" && FEED_VIDEO_ID.test(vid)) return vid;
    }
  }

  for (const v of Object.values(o)) {
    if (v && typeof v === "object") {
      const found = extractVideoIdFromChannelFeedNode(v, depth + 1, tracker);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Maps a search-feed video node (Video, CompactVideo, GridVideo, …) into our summary shape.
 */
export function feedVideoToVideoLike(v: unknown): VideoLikeForSummary | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const id = o.id;
  if (typeof id !== "string" || !FEED_VIDEO_ID.test(id)) return null;

  const title = cleanYtText(o.title);

  const author = o.author;
  const channelName =
    (author && typeof author === "object" && author !== null
      ? cleanYtText((author as { name?: unknown }).name)
      : undefined) ?? "Unknown channel";

  const uploadedAt = cleanYtText(o.published);

  const thumbs = o.thumbnails as Thumbnailish[] | undefined;
  let thumbnailUrls = collectThumbnailUrls(thumbs);
  const best =
    o.best_thumbnail &&
    typeof o.best_thumbnail === "object" &&
    o.best_thumbnail !== null &&
    typeof (o.best_thumbnail as { url?: string }).url === "string"
      ? (o.best_thumbnail as { url: string }).url
      : undefined;
  if (best) {
    try {
      const c = canonicalYoutubeThumbnailUrl(best);
      thumbnailUrls = [c, ...thumbnailUrls.filter((u) => u !== c)];
    } catch {
      /* ignore */
    }
  }

  let live = false;
  let durationFormatted = "—";
  try {
    live = isLiveFeedEntry(o);
    durationFormatted = live ? "LIVE" : durationTextFromFeedEntry(o);
  } catch {
    live = false;
    durationFormatted = "—";
  }

  return {
    id,
    title,
    channelName,
    durationFormatted,
    uploadedAt,
    live,
    kind: durationFormatted === "SHORT" ? "short" : "video",
    thumbnailUrls,
  };
}

const SHELF_TYPES = new Set([
  "GridShelfView",
  "Shelf",
  "RichShelf",
  "ReelShelf",
  "HorizontalCardList",
  "HorizontalList",
  "ExpandedShelfContents",
  "VerticalList",
]);

function nodeType(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const type = (node as { type?: unknown }).type;
  return typeof type === "string" ? type : "";
}

function videoIdFromNode(node: unknown): string | null {
  if (!node || typeof node !== "object") return null;
  const o = node as Record<string, unknown>;
  const endpoint = o.on_tap_endpoint as
    | { payload?: { videoId?: unknown } }
    | undefined;
  const candidates = [
    o.id,
    o.video_id,
    o.content_id,
    endpoint?.payload?.videoId,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && FEED_VIDEO_ID.test(candidate)) {
      return candidate;
    }
  }
  if (typeof o.entity_id === "string") {
    const fromEntity = o.entity_id.replace(/^shorts-shelf-item-/, "");
    if (FEED_VIDEO_ID.test(fromEntity)) return fromEntity;
  }
  return null;
}

/** Shorts shelf tiles use `entity_id` / a reel endpoint, not `id`. */
export function shortsLockupToVideoLike(v: unknown): VideoLikeForSummary | null {
  if (nodeType(v) !== "ShortsLockupView") return null;
  const id = videoIdFromNode(v);
  if (!id) return null;
  const o = v as Record<string, unknown>;
  const overlay = o.overlay_metadata as
    | { primary_text?: unknown; secondary_text?: unknown }
    | undefined;
  const title =
    cleanYtText(overlay?.primary_text) ||
    cleanYtText(o.accessibility_text) ||
    "Short";
  const secondary = cleanYtText(overlay?.secondary_text);
  const uploadedAt = secondary
    ?.split("·")
    .map((part) => part.trim())
    .find((part) => isRelativeDateText(part));
  const thumbs = o.thumbnail as { url?: string }[] | undefined;
  const thumbnailUrls = Array.isArray(thumbs)
    ? collectThumbnailUrls(
        thumbs.flatMap((thumb) =>
          thumb && typeof thumb.url === "string" && thumb.url
            ? [{ url: thumb.url }]
            : [],
        ),
      )
    : [];

  return {
    id,
    title,
    channelName: "Unknown channel",
    durationFormatted: "SHORT",
    uploadedAt,
    live: false,
    kind: "short",
    thumbnailUrls: thumbnailUrls.length
      ? thumbnailUrls
      : [preferredYoutubeThumbnailPath(id)],
  };
}

function reelItemToVideoLike(v: unknown): VideoLikeForSummary | null {
  if (nodeType(v) !== "ReelItem") return null;
  const id = videoIdFromNode(v);
  if (!id) return null;
  const o = v as Record<string, unknown>;
  const author = o.author;
  const channelName =
    (author && typeof author === "object"
      ? cleanYtText((author as { name?: unknown }).name)
      : undefined) ?? "Unknown channel";
  const thumbs = o.thumbnails as Thumbnailish[] | undefined;
  const thumbnailUrls = collectThumbnailUrls(thumbs);
  return {
    id,
    title: cleanYtText(o.title) || cleanYtText(o.accessibility_text) || "Short",
    channelName,
    durationFormatted: "SHORT",
    live: false,
    kind: "short",
    thumbnailUrls: thumbnailUrls.length
      ? thumbnailUrls
      : [preferredYoutubeThumbnailPath(id)],
  };
}

export function isShortSearchNode(node: unknown): boolean {
  const type = nodeType(node);
  if (type === "ShortsLockupView" || type === "ReelItem") return true;
  if (type === "LockupView") {
    const contentType = (node as { content_type?: unknown }).content_type;
    return contentType === "SHORTS" || contentType === "SHORT";
  }
  return false;
}

/**
 * One search-result node in YouTube's visual order.
 * Shelves are expanded by the caller; this maps a single video-like node.
 */
export function mapSearchFeedNode(node: unknown): VideoLikeForSummary | null {
  try {
    const short = shortsLockupToVideoLike(node);
    if (short) return short;
    const reel = reelItemToVideoLike(node);
    if (reel) return reel;
    const lockup = lockupViewVideoToVideoLike(node);
    if (lockup) return lockup;
    if (nodeType(node) === "LockupView") {
      const contentType = (node as { content_type?: unknown }).content_type;
      if (contentType === "SHORTS" || contentType === "SHORT") {
        const id = videoIdFromNode(node);
        if (!id) return null;
        const asVideo = { ...(node as object), content_type: "VIDEO", content_id: id };
        const mapped = lockupViewVideoToVideoLike(asVideo);
        if (!mapped) return null;
        return {
          ...mapped,
          kind: "short",
          durationFormatted:
            mapped.durationFormatted && mapped.durationFormatted !== "—"
              ? mapped.durationFormatted
              : "SHORT",
        };
      }
    }
    const video = feedVideoToVideoLike(node);
    if (video && isShortSearchNode(node)) {
      return { ...video, kind: "short", durationFormatted: "SHORT" };
    }
    return video;
  } catch {
    return null;
  }
}

/** Child nodes of a search shelf, in display order. */
export function searchShelfChildren(node: unknown): unknown[] {
  if (!SHELF_TYPES.has(nodeType(node))) return [];
  const o = node as Record<string, unknown>;
  const out: unknown[] = [];
  for (const bucket of [o.contents, o.items, o.cards, o.content]) {
    if (Array.isArray(bucket)) out.push(...bucket);
    else if (bucket && typeof bucket === "object") out.push(bucket);
  }
  return out;
}

export function isSearchShelfNode(node: unknown): boolean {
  return SHELF_TYPES.has(nodeType(node));
}

/** Shorts-tab item. Anything this tab returns is treated as a short. */
export function channelShortToVideoLike(v: unknown): VideoLikeForSummary | null {
  const mapped = mapSearchFeedNode(v);
  if (mapped && (mapped.kind === "short" || mapped.durationFormatted === "SHORT" || isShortSearchNode(v))) {
    return { ...mapped, kind: "short" };
  }
  const video = channelFeedVideoToVideoLike(v);
  if (!video) return mapped ? { ...mapped, kind: "short" } : null;
  return {
    ...video,
    kind: "short",
    durationFormatted:
      video.durationFormatted && video.durationFormatted !== "—"
        ? video.durationFormatted
        : "SHORT",
  };
}

/**
 * Channel tab feeds sometimes omit a top-level `id`; walk renderer-shaped nodes for a watch id.
 */
export function channelFeedVideoToVideoLike(v: unknown): VideoLikeForSummary | null {
  const direct = feedVideoToVideoLike(v);
  if (direct) return direct;
  const fromLockup = lockupViewVideoToVideoLike(v);
  if (fromLockup) return fromLockup;
  const extracted = extractVideoIdFromChannelFeedNode(v);
  if (!extracted || typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  const merged = { ...o, id: extracted };
  return feedVideoToVideoLike(merged);
}

export function formatYoutubeDurationSeconds(total: number | undefined): string {
  if (total == null || !Number.isFinite(total) || total < 0) return "—";
  const s = Math.floor(total);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }
  return `${m}:${String(r).padStart(2, "0")}`;
}

function parseCountDigits(text: string | undefined): number | undefined {
  if (!text) return undefined;
  const digits = text.replace(/[^\d]/g, "");
  if (!digits) return undefined;
  const n = Number.parseInt(digits, 10);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * View count from `primary_info` (the InnerTube `/next` response). This is the
 * datacenter-reliable source: `basic_info.view_count` comes from `/player`, which is
 * bot-challenged from Vercel IPs, whereas `/next` is not.
 */
function viewCountFromPrimaryInfo(
  primary: YT.VideoInfo["primary_info"],
): number | undefined {
  const vc = primary?.view_count;
  if (!vc) return undefined;
  if (
    typeof vc.original_view_count === "number" &&
    vc.original_view_count > 0
  ) {
    return vc.original_view_count;
  }
  // `view_count` is the long form ("1,234,567 views"); short_view_count ("1.2M")
  // is intentionally not digit-stripped because it would yield a wrong number.
  return parseCountDigits(vc.view_count?.toString());
}

function channelThumbnailUrlFromVideoInfo(info: YT.VideoInfo): string | undefined {
  const author = info.secondary_info?.owner?.author;
  if (!author) return undefined;
  const best = author.best_thumbnail;
  if (best?.url) {
    try {
      return canonicalYoutubeThumbnailUrl(best.url);
    } catch {
      return undefined;
    }
  }
  const thumbs = author.thumbnails;
  const last = thumbs?.length ? thumbs[thumbs.length - 1] : undefined;
  if (last?.url) {
    try {
      return canonicalYoutubeThumbnailUrl(last.url);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function videoInfoToWatchDetails(
  info: YT.VideoInfo,
  id: string,
): WatchVideoDetails {
  const bi = info.basic_info;
  const primary = info.primary_info;
  const owner = info.secondary_info?.owner?.author;
  const live = Boolean(bi.is_live || bi.is_live_content);

  // `basic_info` is populated from the InnerTube `/player` endpoint, which is
  // bot-challenged from datacenter IPs (e.g. Vercel) and comes back empty there.
  // `primary_info` / `secondary_info` come from `/next` (same response that powers
  // the watch-next rail and comments), which is NOT gated — so fall back to those
  // fields to keep watch metadata populated server-side in production.
  const title =
    cleanYtText(bi.title) ?? cleanYtText(primary?.title) ?? "Video";
  const channel = bi.channel;
  const channelName =
    cleanYtText(channel?.name) ??
    cleanYtText(bi.author) ??
    cleanYtText(owner?.name) ??
    "Unknown channel";
  const channelId = cleanYtText(channel?.id) ?? cleanYtText(owner?.id);
  const channelUrl = cleanYtText(channel?.url) ?? cleanYtText(owner?.url);
  const channelThumbnailUrl = channelThumbnailUrlFromVideoInfo(info);

  const thumbList = collectThumbnailUrls(
    bi.thumbnail as Thumbnailish[] | undefined,
  );
  const uploadedAt =
    cleanYtText(primary?.relative_date) ?? cleanYtText(primary?.published);

  const views =
    (typeof bi.view_count === "number" && bi.view_count > 0
      ? bi.view_count
      : undefined) ??
    viewCountFromPrimaryInfo(primary) ??
    0;

  const videoLike: VideoLikeForSummary = {
    id,
    title,
    channelName,
    durationFormatted: live ? "LIVE" : formatYoutubeDurationSeconds(bi.duration),
    uploadedAt,
    live,
    thumbnailUrls: thumbList,
  };

  const description =
    info.secondary_info?.description?.toString()?.trim() ||
    bi.short_description?.trim();

  return {
    id,
    title,
    channelName,
    channelId,
    channelUrl,
    channelThumbnailUrl,
    uploadedAt,
    views,
    description: description || undefined,
    thumbnailUrl: preferredYoutubeThumbnailPath(id, videoLike),
    source: "youtubei.js",
  };
}
