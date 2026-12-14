# Watch Progress Persistence

## Ideal shape (React + Vercel + Supabase, especially Safari / iOS)

- **Separate concerns**: sample playback in a tight loop (time / player API reads), persist on a **different cadence** (throttled Supabase upserts, coalesced disk). Never block the player thread on JSON, `localStorage`, or awaited network.
- **React**: keep **hot-path progress off React state**. A ref-backed overlay (or external store) holds seconds-until-flush; React state updates on lifecycle (pause, ended, interval persist, tab hide) or when list metadata changes. That avoids re-rendering unrelated `useCloudLibrary()` consumers during playback—important on iOS where main-thread work competes with compositing and video decode.
- **Supabase**: throttle writes (e.g. 10–30s while playing); use **upsert** with a stable primary key per user + video; **fire-and-forget** from the client so microtasks from `fetch` resolution do not chain after each sample. RLS stays on; never use service role in the browser.
- **Vercel**: the browser talks to Supabase directly; no custom server is required for basic progress. For **unload / BFCache** hardening, a tiny **Route Handler** that accepts `navigator.sendBeacon` (or `fetch(..., { keepalive: true })`) can persist a last position when the SPA is torn down—optional infra if tab-close drops remain too common on iOS.
- **Safari / iOS gotchas**:
  - `requestIdleCallback` is **not dependable** on all WebKit builds; always **fallback** to `setTimeout(0)` (this app does).
  - Prefer **`pagehide` + `visibilitychange`** for flush; add **`freeze`** (Page Lifecycle) so progress is written when the page enters the back/forward cache.
  - Timers throttle in background tabs; rely on **flush on hide / pause / unmount**, not on background `setInterval` alone.

## Decision

Progress tracking saves the last real position before a pause, background, or kill. It does not move the playhead.

- Read the player's position about once a second and remember it in a ref, including when the player never reports that it is playing. That tick does not update React state, does not write storage, and does not seek.
- A scrub is saved once the new position shows up on two reads, or immediately when the jump is 15 seconds or less. Skipping back 30 seconds or seeking back 10 minutes is the resume time. The pause at the start of a drag still reports the old position, so that first read is not the one that sticks.
- A single reading that jumps more than 15 seconds is not stored yet. If the next read is back with playback, the spike is dropped. If the next read is still at the new time, that time is the resume point, including a rewind.
- On pause, hide, page hide, freeze, stop, and unmount, store the player clock. A read of exactly 0, or a read that snapped back to the timestamp the video opened at, keeps the last real position instead. A clock that moved forward because playback continued is kept, even when it jumped more than 15 seconds.
- Write that number to the device and the account about every 10 seconds the playhead moves, and on pause, ended, hide, page hide, freeze, and unmount.

The player opens at the saved time. If playback is actually running from the beginning, seek to that time. If the seek never lands and the viewer keeps watching from another point, drop the outstanding resume and save this playback instead — otherwise the old checkpoint freezes forever. Coming back to a backgrounded app seeks once when the clock has snapped back to the opening. Do not seek on ordinary samples. Seeking on a sample, or updating React on every sample, is the stutter.

## Rationale

One-second sampling only updates a ref. The jank comes from writing storage or React state on that tick, or from seeking the player because a sample looked wrong.

`localStorage.setItem` blocks the main thread, so it should be batched rather than called every second. Supabase writes should also be throttled to avoid unnecessary network traffic and database churn.

Signed-in users rely on Supabase for cross-device continuity. `localStorage` remains useful as a local fallback and recovery checkpoint, but it should not mirror every cloud sync tick.

## Vercel Hobby tuning

Signed-in cloud sync is **not** a Vercel function invocation (browser → Supabase), but it still drives **database writes and egress**. On the [Hobby](https://vercel.com/docs/plans/hobby) plan, if Supabase write volume or cross-device lag is acceptable to trade off:

- Increase `SIGNED_IN_CLOUD_SYNC_INTERVAL_MS` in `src/components/LiteYouTubeEmbed.tsx` from **15_000** to **30_000** (~half the periodic upserts while playing).

**Keep 15s when:**

- Cross-device resume should update within ~15s during an active watch.
- Users often hard-close tabs without pause (periodic sync is the main backup before `pagehide` flush).

**30s is reasonable when:**

- Traffic is small and Supabase write quota matters more than mid-play sync freshness.
- Same-device UX is enough (in-memory + React state still sample every 1s; pause/hide/ended still flush immediately).

## Future Options

If watch history grows enough that JSON snapshots in `localStorage` become expensive, move progress/history persistence to IndexedDB or a small wrapper such as `idb-keyval`.

## Implementation notes (in-app)

- **In-memory samples** (every ~1s while playing, no disk/cloud flags): updates merge into a **`Map` ref** (`watchProgressLiveRef`) so **React state is not updated** on each tick once a row exists. `getProgressByVideoId` / `getResumeSeconds` merge ref + state so resume math stays correct; pause / periodic persist / cloud sync **delete the ref slice** and commit canonical rows to state + disk/cloud.
- **First sample for a new video** still inserts into React state once (metadata + row presence).
- **Anonymous periodic `localStorage`**: writes are coalesced and flushed via `requestIdleCallback` (with `setTimeout(0)` fallback and `timeout: 2000`) so `JSON.stringify` + `setItem` run off the playback hot path when possible. Pause/ended/hide/unmount still flush synchronously.
- **Cloud upserts**: Supabase `upsert` is fire-and-forget (no `await` in the progress path) so promise resolution work does not chain off the sampling cadence; failures are swallowed like before.
- **Player access**: the embedded YT player is cached in a ref after first resolve so progress sampling does not `await getYTPlayer()` every tick.

## Possible infra follow-ups

- **IndexedDB / `idb-keyval`** if the serialized watch-progress blob grows large enough that even deferred writes cause hitches.
- **Background Sync / service worker queue** for offline or flaky networks (not a substitute for throttling on the client).
- **Split React context** so the watch page does not propagate `watchProgress` updates to the entire app tree if profiling still shows render overhead once per second after the above.
