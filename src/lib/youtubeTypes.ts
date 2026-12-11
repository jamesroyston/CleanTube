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
  /**
   * Paid channel upload. It will not play unless the viewer is signed into
   * YouTube and a member of that channel.
   */
  membersOnly?: boolean;
  /** Best-effort ordered URLs from the API (plus canonicalized). */
  thumbnailUrls: string[];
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
