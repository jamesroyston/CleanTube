# Channel search: single best guess

## Problem

Showing four channel cards on every keyword search felt noisy. Many queries are video-intent; the channel tab’s #1 hit is often unrelated (e.g. `"apple"`, `"history"`).

## Approach

InnerTube channel search does not return explicit relevance scores. We:

1. Fetch the first several channel results (`searchChannels(query, 8)`). One InnerTube page already contains them.
2. Run a **local heuristic** (`scoreChannelQueryMatch`) on title + handle vs the query. Spacing is ignored, so "Thrasher Magazine" matches "ThrasherMagazine".
3. Show the highest-scoring card when it meets a threshold; otherwise show **no** channel row (videos only). Earlier results win a tie.

## Validator rules (summary)

- Normalize: lowercase, strip `@`, drop filler words (`official`, `channel`, …).
- High confidence: exact match, substring match, strong token overlap, or the same name with spaces removed.
- Stricter threshold for short or single-word queries (more false positives).

## Not practical today

- ML / embedding relevance without a new backend.
- Guaranteed correctness for ambiguous names without user confirmation UI.

## Future options

- “Did you mean {channel}?” confirm chip when score is borderline.
- Stricter mode using YouTube Data API `search.list` + `channelId` filter (see `docs/spike-strict-yt-search.md`).
