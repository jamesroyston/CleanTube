export type VideoKind = "video" | "short";

/** True for an explicit short, or the legacy `"SHORT"` duration sentinel. */
export function isShortVideo(video: {
  kind?: VideoKind | null;
  durationFormatted?: string | null;
}): boolean {
  return video.kind === "short" || video.durationFormatted === "SHORT";
}

/**
 * Minimal video shape for search/grid serialization (youtubei.js feed entries, etc.).
 */
export type VideoLikeForSummary = {
  id: string;
  title?: string;
  channelName?: string;
  durationFormatted: string;
  uploadedAt?: string;
  live: boolean;
  /** Best-effort ordered URLs from the API (plus canonicalized). */
  thumbnailUrls: string[];
  /** Omitted on older cached payloads; treat those as long-form unless duration is `"SHORT"`. */
  kind?: VideoKind;
};

/** @deprecated Legacy URLs may still carry `popular`; API normalizes to latest. */
export type ChannelSortMode = "latest" | "popular";

export type ChannelDetails = {
  id: string;
  title: string;
  handle?: string;
  description?: string;
  channelUrl: string;
  thumbnailUrl?: string;
  bannerUrl?: string;
  subscriberText?: string;
  videoCountText?: string;
  viewCountText?: string;
  joinedDateText?: string;
  /** YouTube exposes a Shorts tab for this channel. */
  hasShorts?: boolean;
  source: "youtubei.js" | "data-api";
};

export type ChannelVideosPage = {
  channel: ChannelDetails;
  videos: VideoLikeForSummary[];
  sort: ChannelSortMode;
  pageToken?: string;
  nextPageToken?: string;
  previousPageToken?: string;
  totalPages?: number;
  /**
   * v2 / heuristics: hint for empty grid UX when the channel resolved but no rows mapped.
   */
  emptyGridHint?: "none" | "try_again" | "likely_empty";
  /** True when pagination stopped early because a continuation threw (deep pages). */
  gridPartialLoad?: boolean;
  /** True when some feed items could not be mapped (debug / UX). */
  gridSourceLostItems?: boolean;
  /** Which channel tab this page was loaded for. Absent means videos. */
  tab?: "videos" | "shorts";
};

export type ChannelSearchResult = {
  id: string;
  title: string;
  handle?: string;
  description?: string;
  channelUrl: string;
  thumbnailUrl?: string;
  subscriberText?: string;
  videoCountText?: string;
};

export type MixedSearchResults = {
  channels: ChannelSearchResult[];
  videos: VideoLikeForSummary[];
};

export type WatchVideoDetails = {
  id: string;
  title: string;
  channelName: string;
  channelId?: string;
  channelUrl?: string;
  /** Channel / author avatar when the source exposes it (not the video still). */
  channelThumbnailUrl?: string;
  uploadedAt?: string;
  views: number;
  description?: string;
  thumbnailUrl?: string;
  source: "youtubei.js" | "oembed" | "data-api";
};

export type WatchVideoComment = {
  id: string;
  authorName: string;
  authorChannelId?: string;
  authorUrl?: string;
  authorThumbnailUrl?: string;
  content: string;
  publishedTime?: string;
  likeCount?: string;
  replyCount?: string;
  pinned: boolean;
  hearted: boolean;
  authorIsChannelOwner: boolean;
};

export type WatchVideoCommentSort = "top" | "newest";

export type WatchVideoComments = {
  countText?: string;
  sort: WatchVideoCommentSort;
  page: number;
  hasMore: boolean;
  comments: WatchVideoComment[];
  /**
   * When set, the server stopped walking InnerTube continuations early (CPU guardrail).
   */
  fetchLimitedNote?: string;
};
