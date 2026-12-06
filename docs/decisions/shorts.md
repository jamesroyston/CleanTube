# Shorts

CleanTube plays YouTube Shorts in a vertical player at `/shorts/[id]`. Long-form watch pages stay at `/watch/[id]`.

## Identity

A video is a short when `kind` is `"short"` or `durationFormatted` is the legacy sentinel `"SHORT"`. Search shelves (`ShortsLockupView`, `ReelItem`, shorts lockups) set that flag. Channel upload grids and the long-form watch-next rail keep `kind !== "short"`.

## Where a short opens

- **For You.** Shorts are pulled out of the 16:9 rows into one Shorts carousel. The row mixes reel sequences for the two most recent watches (related) with one older watch or one hop further along that sequence (discovery), then a few shorts from saved channels. Opening a card stores that row and goes to `/shorts/[id]?from=foryou`. The player starts on the opened short and inserts that short's reel sequence immediately after it.
- **Channel.** Channels with a Shorts tab (`hasShorts`) show Videos | Shorts. Videos stays the current URL. Shorts is `?tab=shorts`. Cards open `/shorts/[id]?channel={channelId}` and the queue is that channel's shorts pages, then the reel sequence.
- **Direct.** A pasted `/shorts/{id}` URL, the header search box, and a short in search results open `/shorts/[id]` with no seed. The queue is YouTube's reel sequence from the start. Search still lists shorts in the same result grid, with a 9:16 thumb and the title scrolling along the bottom.

## Recommendations

`Innertube.getShortsVideoInfo(videoId)` loads `/reel/reel_watch_sequence`. `watch_next_feed` is the next shorts, and `getWatchNextContinuation()` extends that page. The route `GET /api/shorts/[id]/sequence` returns those ids. A `video:` continuation starts a new sequence at the last short, because the library keeps the raw reel cursor private. This is YouTube's anonymous swipe-next chain for that short, not the signed-in YouTube home shelf and not the For You ranker. The normal watch-next sidebar is still long-form only.

The active slide mounts `lite-youtube` and calls `activate()` as soon as it mounts, the same way the watch player starts. `autoplay=1` is in the embed params and the attached player is set to full volume. There is no second tap-to-play gate. Leaving the player stops and blanks that frame so audio does not continue. Reaching the end of a short does not advance; the viewer swipes. CleanTube does not download streams. Shorts do not write Continue Watching.

Portrait watch keeps the sheet on `main`. Shorts do not hide the portrait watch header or add a second on-video back swipe.

The browse app bar is hidden on `/shorts/` and on the portrait watch page. Portrait watch pads the page by at least 59px (or the real safe-area inset when that is larger), because `env(safe-area-inset-top)` is often 0 while the Dynamic Island still covers the top of the screen. A back control sits on the video, and a downward swipe on the player, while the page is at the top, goes back. The shorts player uses the same top floor.

## Back navigation

`/shorts/` uses the same return target and installed-app history rules as `/watch/`. The player hides the bottom nav and draws its own back button.
