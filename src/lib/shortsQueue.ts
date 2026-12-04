import { isValidYoutubeVideoId } from "@/lib/youtubeUrl";

const FOR_YOU_QUEUE_KEY = "cleantube-shorts-foryou-queue";

export type StoredShort = {
  id: string;
  title: string;
  channelName: string;
  thumbnailUrl?: string;
  channelId?: string;
};

export function shortsPlayerHref(
  videoId: string,
  options?: { channelId?: string; fromForYou?: boolean },
): string {
  const qs = new URLSearchParams();
  if (options?.fromForYou) qs.set("from", "foryou");
  if (options?.channelId) qs.set("channel", options.channelId);
  const query = qs.toString();
  return `/shorts/${encodeURIComponent(videoId)}${query ? `?${query}` : ""}`;
}

export function storeForYouShortsQueue(videos: StoredShort[]): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = videos
      .filter((video) => isValidYoutubeVideoId(video.id))
      .slice(0, 24);
    sessionStorage.setItem(FOR_YOU_QUEUE_KEY, JSON.stringify(trimmed));
  } catch {
    /* ignore quota / private mode */
  }
}

export function readForYouShortsQueue(): StoredShort[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(FOR_YOU_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: StoredShort[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      if (typeof record.id !== "string" || !isValidYoutubeVideoId(record.id)) {
        continue;
      }
      out.push({
        id: record.id,
        title:
          typeof record.title === "string" && record.title.trim()
            ? record.title
            : "Short",
        channelName:
          typeof record.channelName === "string" && record.channelName.trim()
            ? record.channelName
            : "Unknown channel",
        thumbnailUrl:
          typeof record.thumbnailUrl === "string"
            ? record.thumbnailUrl
            : undefined,
        channelId:
          typeof record.channelId === "string" ? record.channelId : undefined,
      });
    }
    return out;
  } catch {
    return [];
  }
}
