import type { ChannelSearchResult } from "@/lib/youtubeTypes";

/** Strip noise words and normalize for fuzzy channel↔query comparison. */
export function normalizeChannelMatchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(
      /\b(official|channel|tv|youtube|videos|vevo|music|the)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

function tokenSet(text: string): Set<string> {
  return new Set(
    text
      .split(" ")
      .map((t) => t.trim())
      .filter((t) => t.length > 1),
  );
}

/** "Thrasher Magazine" and "ThrasherMagazine" compare as the same name. */
function compactChannelMatchText(value: string): string {
  return value.replace(/\s+/g, "");
}

/**
 * High score when the query and the name are the same aside from spaces,
 * or the query is most of a concatenated name ("thrasher mag" → ThrasherMagazine).
 * A short word buried in a longer name ("magazine" inside ThrasherMagazine) stays low.
 */
function scoreCompactNameMatch(query: string, name: string): number {
  const q = compactChannelMatchText(query);
  const target = compactChannelMatchText(name);
  if (!q || !target) return 0;
  if (q === target) return 1;

  const shorter = q.length < target.length ? q : target;
  const longer = q.length < target.length ? target : q;
  if (longer.startsWith(shorter) && shorter.length / longer.length >= 0.62) {
    return 0.92;
  }

  const tokens = [...tokenSet(query)];
  if (tokens.length < 2) return 0;
  if (!tokens.every((token) => target.includes(token))) return 0;
  const coverage =
    tokens.reduce((sum, token) => sum + token.length, 0) / target.length;
  return coverage >= 0.75 ? 0.9 : 0;
}

/**
 * Score in [0, 1] how well a channel search hit matches the user's query.
 * Heuristic only — InnerTube does not expose relevance scores.
 */
export function scoreChannelQueryMatch(
  query: string,
  channel: ChannelSearchResult,
): number {
  const q = normalizeChannelMatchText(query);
  if (!q) return 0;

  const title = normalizeChannelMatchText(channel.title);
  const handle = channel.handle
    ? normalizeChannelMatchText(channel.handle)
    : "";

  const compactScore = Math.max(
    scoreCompactNameMatch(q, title),
    handle ? scoreCompactNameMatch(q, handle) : 0,
  );

  if (q === title || (handle && q === handle)) return 1;
  if (compactScore >= 0.92) return compactScore;
  if (title && (title.includes(q) || q.includes(title))) return 0.92;
  if (handle && (handle.includes(q) || q.includes(handle))) return 0.9;
  if (compactScore > 0) return compactScore;

  const qTokens = tokenSet(q);
  if (qTokens.size === 0) return 0;

  const titleTokens = [...tokenSet(title), ...tokenSet(handle)];
  if (titleTokens.length === 0) return 0;

  let overlap = 0;
  for (const t of qTokens) {
    if (titleTokens.includes(t)) overlap += 1;
  }
  const tokenRatio = overlap / qTokens.size;

  const prefixBonus =
    title.startsWith(q) || q.startsWith(title) || (handle && handle.startsWith(q))
      ? 0.15
      : 0;

  return Math.min(1, tokenRatio + prefixBonus);
}

function minAcceptScore(query: string): number {
  const trimmed = query.trim();
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (trimmed.length <= 4 || words.length === 1) return 0.82;
  if (words.length === 2) return 0.72;
  return 0.65;
}

/**
 * Returns at most one channel — the best title/handle match from the channel
 * results — when it plausibly matches the query; otherwise an empty list.
 * Earlier results win ties, so YouTube's ranking still breaks a draw.
 */
export function pickBestGuessChannels(
  query: string,
  channels: ChannelSearchResult[],
): ChannelSearchResult[] {
  let best: ChannelSearchResult | null = null;
  let bestScore = -1;
  for (const channel of channels) {
    const score = scoreChannelQueryMatch(query, channel);
    if (score > bestScore) {
      best = channel;
      bestScore = score;
    }
  }
  if (!best || bestScore < minAcceptScore(query)) return [];
  return [best];
}
