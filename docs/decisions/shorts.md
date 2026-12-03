# Shorts

CleanTube plays YouTube Shorts in a vertical player at `/shorts/[id]`. Long-form watch pages stay at `/watch/[id]`.

## Identity

A video is a short when `kind` is `"short"` or `durationFormatted` is the legacy sentinel `"SHORT"`. Search shelves (`ShortsLockupView`, `ReelItem`, shorts lockups) set that flag. Channel upload grids and the long-form watch-next rail keep `kind !== "short"`.

## Where a short opens

- **For You.** Shorts are pulled out of the 16:9 rows into one Shorts carousel. The row leads with YouTube's reel sequence (seeded from the latest watched video, or a library short when there is no history), then a few shorts from saved channels. Opening a card stores that row and goes to `/shorts/[id]?from=foryou`. The player starts on the opened short and inserts the reel sequence immediately after it.
- **Channel.** Channels with a Shorts tab (`hasShorts`) show Videos | Shorts. Videos stays the current URL. Shorts is `?tab=shorts`. Cards open `/shorts/[id]?channel={channelId}` and the queue is that channel's shorts pages, then the reel sequence.
- **Direct.** A pasted `/shorts/{id}` URL, the header search box, and a short in search results open `/shorts/[id]` with no seed. The queue is YouTube's reel sequence from the start. Search still lists shorts in the same result grid; the card is 9:16 and badged Short.

## Recommendations

`Innertube.getShortsVideoInfo(videoId)` loads `/reel/reel_watch_sequence`. `watch_next_feed` is the next shorts, and `getWatchNextContinuation()` extends that page. The route `GET /api/shorts/[id]/sequence` returns those ids. A `video:` continuation starts a new sequence at the last short, because the library keeps the raw reel cursor private. This is YouTube's anonymous swipe-next chain for that short, not the signed-in YouTube home shelf and not the For You ranker. The normal watch-next sidebar is still long-form only.

Playback is a YouTube embed in a 9:16 frame. It starts muted so the browser allows autoplay, then unmutes once playback has started. Reaching the end of a short does not advance; the viewer swipes. CleanTube does not download streams. Shorts do not write Continue Watching.

The browse app bar is hidden on `/shorts/` and on the portrait watch page. Portrait watch puts a back control on the video and treats a downward swipe on the player, while the page is at the top, as back.

## Back navigation

`/shorts/` uses the same return target and installed-app history rules as `/watch/`. The player hides the bottom nav and draws its own back button.
