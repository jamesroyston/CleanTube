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
  /**
   * Paid channel upload. It will not play unless the viewer is signed into
   * YouTube and a member of that channel.
   */
  membersOnly?: boolean;
};
