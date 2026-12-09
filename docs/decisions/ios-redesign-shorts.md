# iOS redesign — how Shorts should follow

**Status:** Guidance for a later rebase. Shorts are not on `main`.  
**Follow:** `origin/cursor/shorts-player-e812` (vertical player).  
**Do not revive:** `origin/feat/youtube-shorts`, which centers a 9:16 embed in a normal page.

The redesign on `main` is system blue on softened black and white, and the system font. Bars are **solid**. iOS 26/27 draws its own blur over a home-screen PWA, and a translucent `backdrop-filter` bar stacks a second haze on it. Do not add `backdrop-filter` anywhere in Shorts. The watch page is a sheet that replaces the feed. Shorts should not become a second copy of that sheet.

## Player

`ShortsPlayer` already portals a fixed black stage, plays one iframe, and hides the browse header and bottom nav. Keep that.

- The stage stays `#000` in light and dark. Do not paint it with the light grouped background (`#F2F2F7`).
- Do not wrap the reel in `WatchSheetFrame`. Vertical drag changes shorts. Back stays the button and the system edge swipe.
- Controls on the video are solid `#1C1C1E` with white icons. Do not use `tintedGlassSx` for them. That token is the app-bar fill (`#141416` in dark mode), so it disappears on the black stage. Do not tint the icons system blue.
- The bottom title gradient stays a solid black fade. Do not add `backdrop-filter` there. The picture is a cross-origin iframe, so a blur would not frost the video and would cost a full-width layer on every slide.
- Title and channel stay white on that fade. `text.secondary` is for pages, not for type on top of video.
- One iframe for the active slide. Neighbors stay thumbnails. Do not keep the For You carousels mounted under the portal.
- A video opened from the app starts playing on its own. `LiteYouTubeEmbed` calls `activate()` when the element mounts. The active Shorts slide should do the same. Do not add a second tap-to-play gate.
- Captions stay off when a video opens, including a resume after the app was closed. Do not let the YouTube account default turn them back on. Turning them on lasts for that video only.
- Backgrounding the installed app is not a user pause. Coming back resumes only if it was playing. A pause made before leaving stays paused, at that moment, instead of the poster starting the video over. A normal desktop browser tab must not rebuild or restart the player when the window loses focus.

## Cards

For You uses `ShortsCarouselRow` (about 148–168px wide, 9:16). Search and channel Shorts use `VideoCard` with the same aspect and `ShortsCardCaption`.

On rebase, `main` has already removed card shadows and the hover lift. Drop the `cardShadowDark` / `cardShadowLight` import in `VideoCard` instead of restoring it.

Set shorts card radius in pixels (`borderRadius: "12px"`). `borderRadius: 2` in `sx` is a multiple of the theme radius, which is now 10, so `2` becomes 20px. Long-form cards are 12px.

The scrolling caption on the thumbnail can stay. Do not add blur or glass behind it. Reduced motion already stops the loop.

Loading placeholders use MUI’s default pulse on each block. Do not set `animation="wave"`. That sweep was escaping the placeholder and reading as a gray band across the whole page.

Channel and search grids stay denser for shorts (`xs: 6` and up). They sit on the grouped page color like every other card. No separate shorts palette.

## Landscape

The phone rail stays on the right in both rotations. The watch picture is centered on the screen either way. It clears the Dynamic Island and the rail, and it only gets shorter when the island and the rail are on the same side and a full-height picture would not fit. The rail background runs to the screen edge behind the island, so that band is not a second color. There is no on-screen build hash.

Account and settings open as one half sheet over the current page, including watch. Settings is a view inside that sheet, not a route change. Shorts should leave the sheet above the reel. Do not cover it, and do not send theme changes through a separate page.

## Chrome when rebasing

`cursor/shorts-player-e812` hides the header on `/shorts/` and on portrait `/watch/`, and hides the bottom nav on `/shorts/`.

- Keep the header and bottom nav hidden on `/shorts/`. The phone bar is the logo, the word “CleanTube”, a search icon, and the account menu. The bottom nav is a floating pill over the feed: For You, Subscriptions, and Library. The selected tab is a lighter fill, not blue. The pill does not use `backdrop-filter`. Do not add one on the reel or the top bar. None of that should sit on the reel.
- Do not set `data-watch-sheet` and do not reapply “hide the header on portrait watch.” Portrait watch on `main` is the sheet, which hides the app bar itself. The branch’s on-video back swipe would stack a second watch chrome on that sheet.
- `/shorts/` keeps the same return target and installed-app history rules as `/watch/`.
- Outlined and text buttons on `main` use the label color (white in dark mode, black in light), not blue. On-video Shorts type stays white in both schemes, because the stage stays black.

## Boot

There is no boot splash and no status-bar strip. The solid inset band did not change the iOS blur. Do not add `#ct-boot`, `.ct-ios-status-header`, `data-boot-ready`, `data-boot-pending`, `-webkit-background-clip: text`, or a full-screen panel that slides across the page. Those made the whole screen look like a gray wave. Do not cover the reel with a splash or a transparent animated overlay.

## What rebase picks up with no shorts edits

System font, page and card colors, flat cards, the iOS-sized switches, filled fields, the solid app bar, and the watch sheet. Hardcoded white, black, and translucent values inside `ShortsPlayer` and `ShortsCardCaption` do not follow the theme until the swaps above.
