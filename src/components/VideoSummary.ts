import type { VideoKind } from "@/lib/youtubeTypes";

export type VideoSummary = {
  id: string;
  title: string;
  thumbnailUrl: string;
  /** Extra URLs when the primary `thumbnailUrl` 404s (e.g. try API thumb, then other ytimg sizes). */
  thumbnailFallbackUrls?: string[];
  channelName: string;
  durationFormatted: string;
  uploadedAt?: string;
  live: boolean;
  /** Omitted on older cached payloads; `"SHORT"` duration still counts as a short. */
  kind?: VideoKind;
};
