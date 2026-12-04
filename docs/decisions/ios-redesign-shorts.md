# iOS redesign — how Shorts should follow

**Status:** Guidance for a later rebase. Shorts are not on `main`.  
**Follow:** `origin/cursor/shorts-player-e812` (vertical player).  
**Do not revive:** `origin/feat/youtube-shorts`, which centers a 9:16 embed in a normal page.

The redesign on `main` is system blue, grouped gray, true black, the system font, and tinted glass on bars only. The watch page slides up over a flat scrim and **replaces** the feed. Shorts should take the same materials without becoming a second copy of that sheet.

## Player

`ShortsPlayer` already portals a fixed black stage, plays one iframe, and hides the browse header and bottom nav. Keep that.

- The stage stays `#000` in light and dark. Do not paint it with the light grouped background (`#F2F2F7`).
- Do not wrap the reel in `WatchSheetFrame`. Vertical drag changes shorts. Back stays the button and the system edge swipe.
- Glass is only the small controls: the back button, and the desktop previous/next buttons. Use `tintedGlassSx` from `src/theme/glass.ts` (dark wash `rgba(28, 28, 30, 0.82)` plus `blur(20px) saturate(1.5)`). Icons stay white. Do not tint them system blue, and do not use the current `rgba(0,0,0,0.45)` and `rgba(255,255,255,0.08)` discs.
- The bottom title gradient stays a solid black fade. Do not add `backdrop-filter` there. The picture is a cross-origin iframe, so a blur would not frost the video and would cost a full-width layer on every slide.
- Title and channel stay white on that fade. `text.secondary` is for pages, not for type on top of video.
- One iframe for the active slide. Neighbors stay thumbnails. Do not keep the For You carousels mounted under the portal.

## Cards

For You uses `ShortsCarouselRow` (about 148–168px wide, 9:16). Search and channel Shorts use `VideoCard` with the same aspect and `ShortsCardCaption`.

On rebase, `main` has already removed card shadows and the hover lift. Drop the `cardShadowDark` / `cardShadowLight` import in `VideoCard` instead of restoring it.

Set shorts card radius in pixels (`borderRadius: "12px"`). `borderRadius: 2` in `sx` is a multiple of the theme radius, which is now 10, so `2` becomes 20px. Long-form cards are 12px.

The scrolling caption on the thumbnail can stay. Do not add blur or glass behind it. Reduced motion already stops the loop.

Channel and search grids stay denser for shorts (`xs: 6` and up). They sit on the grouped page color like every other card. No separate shorts palette.

## Chrome when rebasing

`cursor/shorts-player-e812` hides the header on `/shorts/` and on portrait `/watch/`, and hides the bottom nav on `/shorts/`.

- Keep the header and bottom nav hidden on `/shorts/`. Those bars are tinted glass now; they still should not sit on the reel.
- Do not reapply “hide the header on portrait watch.” Portrait watch on `main` is the sheet, which has its own close control. Hiding the header again, and the branch’s on-video back swipe, would stack a second watch chrome on the sheet.
- `/shorts/` keeps the same return target and installed-app history rules as `/watch/`.

## What rebase picks up with no shorts edits

System font, page and card colors, flat cards, green switches, filled fields, and the watch sheet. Hardcoded white, black, and translucent values inside `ShortsPlayer` and `ShortsCardCaption` do not follow the theme until the swaps above.
