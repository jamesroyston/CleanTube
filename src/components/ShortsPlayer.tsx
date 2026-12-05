"use client";

import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import type { ChannelPageApiResponse } from "@/app/api/channel/[id]/route";
import { useWatchBackTarget } from "@/hooks/useWatchBackTarget";
import { shouldReplaceWatchBackNavigation } from "@/lib/appShellNavigation";
import {
  registerWatchPlayerStop,
  stopActiveWatchPlayer,
} from "@/lib/watchPlayerLifecycle";
import { readFetchJson } from "@/lib/fetchJson";
import {
  getAttachedLiteYoutubePlayer,
  isLiteYoutubeElementActivated,
  releaseLiteYoutubePlayer,
  stopLiteYoutubePlayer,
} from "@/lib/youtubePlayer";
import {
  ensurePlayerVolume100,
  suppressDefaultCaptions,
} from "@/lib/youtubePlayerControls";
import {
  CT_SAFE_BOTTOM,
  CT_SAFE_TOP,
  PORTRAIT_ISLAND_TOP,
} from "@/lib/mobileLandscape";
import { readForYouShortsQueue, type StoredShort } from "@/lib/shortsQueue";
import { loadYouTubeIframeApi } from "@/lib/youtubeIframeApi";
import {
  claimPrimedYouTube,
  consumeGestureStart,
  playbackParams,
  primeYouTubePlayback,
} from "@/lib/primeYouTubePlayback";
import { toVideoSummaries } from "@/lib/serializeVideo";
import type { ChannelVideosPage } from "@/lib/youtubeTypes";
import type { ShortsQueueItem, ShortsSequencePage } from "@/lib/youtubeShorts";

import "lite-youtube-embed/src/lite-yt-embed.css";

type ShortsPlayerProps = {
  videoId: string;
  fromForYou?: boolean;
  channelId?: string;
};

type QueueMode = "channel" | "foryou" | "reel";

function stubItem(id: string, channelId?: string, channelName?: string): ShortsQueueItem {
  return {
    id,
    title: "Short",
    channelName: channelName?.trim() || "Unknown channel",
    channelId,
    thumbnailUrl: `https://i.ytimg.com/vi/${id}/sddefault.jpg`,
  };
}

function storedToItem(video: StoredShort): ShortsQueueItem {
  return {
    id: video.id,
    title: video.title,
    channelName: video.channelName,
    channelId: video.channelId,
    thumbnailUrl:
      video.thumbnailUrl || `https://i.ytimg.com/vi/${video.id}/sddefault.jpg`,
  };
}

function pageToItems(page: ChannelVideosPage): ShortsQueueItem[] {
  return toVideoSummaries(page.videos).map((video) => ({
    id: video.id,
    title: video.title,
    channelName:
      video.channelName === "Unknown channel"
        ? page.channel.title
        : video.channelName,
    channelId: page.channel.id,
    thumbnailUrl: video.thumbnailUrl,
  }));
}

async function fetchChannelShorts(
  channelId: string,
  pageToken: string,
): Promise<ChannelVideosPage | null> {
  const qs = new URLSearchParams({ tab: "shorts" });
  if (pageToken !== "1") qs.set("page", pageToken);
  const response = await fetch(
    `/api/channel/${encodeURIComponent(channelId)}?${qs.toString()}`,
    { credentials: "same-origin", headers: { Accept: "application/json" } },
  );
  const payload = await readFetchJson<ChannelPageApiResponse>(response);
  if (!response.ok || !("page" in payload) || !payload.page) return null;
  return payload.page;
}

async function fetchSequence(
  videoId: string,
  continuation?: string,
): Promise<ShortsSequencePage | null> {
  const qs = new URLSearchParams();
  if (continuation) qs.set("continuation", continuation);
  const query = qs.toString();
  const response = await fetch(
    `/api/shorts/${encodeURIComponent(videoId)}/sequence${query ? `?${query}` : ""}`,
    { credentials: "same-origin", headers: { Accept: "application/json" } },
  );
  if (!response.ok) return null;
  const payload = await readFetchJson<ShortsSequencePage>(response);
  if (!payload || !Array.isArray(payload.videos)) return null;
  return payload;
}

const SHORTS_EMBED_PARAMS = playbackParams();

/**
 * The opening tap starts the player via `primeYouTubePlayback`. This slot
 * adopts that player. A direct visit keeps the poster, which plays on tap.
 */
function ShortsEmbed({ videoId, title }: { videoId: string; title: string }) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const playerMountRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef(title);
  titleRef.current = title;
  const playerRef = useRef<YT.Player | null>(null);
  const [ready, setReady] = useState(false);
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void import("lite-youtube-embed/src/lite-yt-embed.js").then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const stopPlayer = useCallback(() => {
    stopLiteYoutubePlayer(playerRef.current);
  }, []);

  const releasePlayer = useCallback(() => {
    releaseLiteYoutubePlayer(playerRef.current);
    playerRef.current = null;
  }, []);

  useEffect(() => {
    const unregister = registerWatchPlayerStop(stopPlayer);
    return () => {
      unregister();
      releasePlayer();
    };
  }, [releasePlayer, stopPlayer]);

  useLayoutEffect(() => {
    if (!ready) return;
    const mount = playerMountRef.current;
    if (!mount) return;
    const owned = `${videoId}:${generation}`;
    const existing = mount.querySelector("lite-youtube");
    if (existing?.getAttribute("data-ct-owned") === owned) return;
    mount.replaceChildren();
    const claimed = claimPrimedYouTube(videoId, mount);
    const el = claimed ?? document.createElement("lite-youtube");
    if (!claimed) {
      el.setAttribute("videoid", videoId);
      el.setAttribute("title", titleRef.current);
      el.setAttribute("params", SHORTS_EMBED_PARAMS);
      el.setAttribute("js-api", "");
      el.style.width = "100%";
      el.style.height = "100%";
      el.style.display = "block";
      mount.appendChild(el);
    }
    el.setAttribute("data-ct-owned", owned);
  }, [generation, ready, videoId]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const gestureStarted = consumeGestureStart(shellRef.current);
    if (isLiteYoutubeElementActivated(shellRef.current) && !gestureStarted) {
      playerMountRef.current?.replaceChildren();
      setGeneration((current) => current + 1);
      return;
    }

    const root = shellRef.current;
    if (!root) return;

    const attach = async () => {
      await loadYouTubeIframeApi();
      if (cancelled) return;
      for (let attempt = 0; attempt < 80 && !cancelled; attempt += 1) {
        const el = root.querySelector("lite-youtube");
        if (!el || typeof (el as { getYTPlayer?: unknown }).getYTPlayer !== "function") {
          await new Promise((resolve) => setTimeout(resolve, 100));
          continue;
        }
        const player = await getAttachedLiteYoutubePlayer(root, 4000);
        if (cancelled) return;
        if (!player) return;
        playerRef.current = player;
        ensurePlayerVolume100(player);
        suppressDefaultCaptions(player);
        window.setTimeout(() => {
          if (!cancelled) suppressDefaultCaptions(player);
        }, 800);
        return;
      }
    };

    const onPosterClick = () => {
      root.removeEventListener("click", onPosterClick);
      void attach();
    };
    if (gestureStarted || isLiteYoutubeElementActivated(root)) {
      void attach();
    } else {
      root.addEventListener("click", onPosterClick);
    }

    return () => {
      cancelled = true;
      root.removeEventListener("click", onPosterClick);
    };
  }, [generation, ready, videoId]);

  return (
    <Box
      ref={shellRef}
      sx={{
        position: "relative",
        width: "100%",
        height: "100%",
        bgcolor: "#000",
        "& lite-youtube": {
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          maxWidth: "none",
          backgroundColor: "#000",
        },
        "& lite-youtube iframe": {
          width: "100%",
          height: "100%",
        },
      }}
    >
      <Box ref={playerMountRef} sx={{ position: "absolute", inset: 0 }} />
    </Box>
  );
}

export function ShortsPlayer({
  videoId,
  fromForYou = false,
  channelId,
}: ShortsPlayerProps) {
  const back = useWatchBackTarget();
  const replaceBack = shouldReplaceWatchBackNavigation();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const pendingScroll = useRef<number | null>(null);
  const modeRef = useRef<QueueMode>("reel");
  const nextChannelPage = useRef<string | null>(null);
  const continuationRef = useRef<string | undefined>(undefined);
  const loadingRef = useRef(false);
  const exhaustedRef = useRef(false);
  const idsRef = useRef(new Set<string>([videoId]));
  const itemsRef = useRef<ShortsQueueItem[]>([stubItem(videoId, channelId)]);
  const activeRef = useRef(0);
  const wheelLock = useRef(false);

  const [items, setItems] = useState<ShortsQueueItem[]>(itemsRef.current);
  const [active, setActive] = useState(0);
  const [exhausted, setExhausted] = useState(false);

  const remember = useCallback((next: ShortsQueueItem[]) => {
    itemsRef.current = next;
    idsRef.current = new Set(next.map((item) => item.id));
    setItems(next);
  }, []);

  const replaceQueue = useCallback(
    (next: ShortsQueueItem[], index: number) => {
      const safe = next.length > 0 ? next : [stubItem(videoId, channelId)];
      const clamped = Math.max(0, Math.min(index, safe.length - 1));
      pendingScroll.current = clamped;
      activeRef.current = clamped;
      setActive(clamped);
      remember(safe);
    },
    [channelId, remember, videoId],
  );

  const appendItems = useCallback((
    incoming: ShortsQueueItem[],
    placement: "end" | "after-active" = "end",
  ) => {
    const fresh = incoming.filter((item) => item.id && !idsRef.current.has(item.id));
    if (fresh.length === 0) return 0;
    const prev = itemsRef.current;
    const next =
      placement === "after-active"
        ? [
            ...prev.slice(0, Math.min(activeRef.current, prev.length - 1) + 1),
            ...fresh,
            ...prev.slice(Math.min(activeRef.current, prev.length - 1) + 1),
          ]
        : [...prev, ...fresh];
    remember(next);
    return fresh.length;
  }, [remember]);

  const mergeCurrent = useCallback((current: ShortsQueueItem) => {
    const next = itemsRef.current.map((item) =>
      item.id === current.id
        ? {
            ...item,
            title: current.title || item.title,
            channelName: current.channelName || item.channelName,
            channelId: current.channelId || item.channelId,
            thumbnailUrl: current.thumbnailUrl || item.thumbnailUrl,
          }
        : item,
    );
    remember(next);
  }, [remember]);

  const scrollToIndex = useCallback((index: number) => {
    const el = scrollerRef.current;
    const count = itemsRef.current.length;
    if (!el || count === 0) return;
    const next = Math.max(0, Math.min(index, count - 1));
    activeRef.current = next;
    setActive(next);
    el.scrollTo({ top: next * el.clientHeight, behavior: "smooth" });
  }, []);

  const loadReel = useCallback(
    async (
      seedId: string,
      continuation?: string,
      placement: "end" | "after-active" = "end",
    ) => {
      const page = await fetchSequence(seedId, continuation);
      if (!page) return false;
      if (page.current) mergeCurrent(page.current);
      const added = appendItems(page.videos, placement);
      continuationRef.current = page.continuation;
      if (!page.continuation || (page.videos.length > 0 && added === 0 && !continuation)) {
        exhaustedRef.current = !page.continuation;
        setExhausted(!page.continuation);
      }
      if (added === 0 && continuation) {
        exhaustedRef.current = true;
        setExhausted(true);
      }
      return added > 0;
    },
    [appendItems, mergeCurrent],
  );

  const loadMore = useCallback(async () => {
    if (loadingRef.current || exhaustedRef.current) return;
    loadingRef.current = true;
    try {
      if (
        modeRef.current === "channel" &&
        channelId &&
        nextChannelPage.current
      ) {
        const page = await fetchChannelShorts(channelId, nextChannelPage.current);
        if (page) {
          appendItems(pageToItems(page));
          nextChannelPage.current = page.nextPageToken ?? null;
          if (page.nextPageToken) return;
        }
        modeRef.current = "reel";
      } else if (modeRef.current === "foryou") {
        modeRef.current = "reel";
      }

      if (modeRef.current === "reel") {
        const seed =
          itemsRef.current[itemsRef.current.length - 1]?.id ?? videoId;
        await loadReel(seed, continuationRef.current);
      }
    } finally {
      loadingRef.current = false;
    }
  }, [appendItems, channelId, loadReel, videoId]);

  useEffect(() => {
    let cancelled = false;
    exhaustedRef.current = false;
    setExhausted(false);
    continuationRef.current = undefined;
    nextChannelPage.current = null;

    async function start() {
      loadingRef.current = true;
      try {
        if (fromForYou) {
          const stored = readForYouShortsQueue();
          if (stored.length > 0) {
            const queue = stored.map(storedToItem);
            const index = queue.findIndex((item) => item.id === videoId);
            const ordered =
              index >= 0
                ? queue
                : [stubItem(videoId), ...queue];
            if (cancelled) return;
            modeRef.current = "foryou";
            replaceQueue(ordered, index >= 0 ? index : 0);
            if (!cancelled) {
              await loadReel(videoId, undefined, "after-active");
            }
            return;
          }
        }

        if (channelId) {
          const page = await fetchChannelShorts(channelId, "1");
          if (cancelled) return;
          if (page) {
            const list = pageToItems(page);
            const index = list.findIndex((item) => item.id === videoId);
            const ordered =
              index >= 0
                ? list
                : [stubItem(videoId, page.channel.id, page.channel.title), ...list];
            modeRef.current = page.nextPageToken ? "channel" : "reel";
            nextChannelPage.current = page.nextPageToken ?? null;
            replaceQueue(ordered, Math.max(0, index));
            return;
          }
        }

        modeRef.current = "reel";
        replaceQueue([stubItem(videoId, channelId)], 0);
        if (!cancelled) await loadReel(videoId);
      } finally {
        loadingRef.current = false;
      }
    }

    void start();
    return () => {
      cancelled = true;
    };
  }, [channelId, fromForYou, loadReel, replaceQueue, videoId]);

  useEffect(() => {
    const count = itemsRef.current.length;
    const index = activeRef.current;
    if (count === 0) return;
    if (count > 1 && index < count - 2) return;
    void loadMore();
  }, [active, items.length, loadMore]);

  useLayoutEffect(() => {
    const index = pendingScroll.current;
    const el = scrollerRef.current;
    if (index == null || !el) return;
    el.scrollTo({ top: index * el.clientHeight });
    pendingScroll.current = null;
  }, [items]);

  useEffect(() => {
    const root = scrollerRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!visible) return;
        const index = Number((visible.target as HTMLElement).dataset.index);
        if (!Number.isFinite(index)) return;
        activeRef.current = index;
        setActive(index);
      },
      { root, threshold: [0.6, 0.8] },
    );
    root.querySelectorAll("[data-short-slide]").forEach((slide) => {
      observer.observe(slide);
    });
    return () => observer.disconnect();
  }, [items]);

  useEffect(() => {
    const root = scrollerRef.current;
    if (!root) return;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) < 8) return;
      event.preventDefault();
      if (wheelLock.current) return;
      wheelLock.current = true;
      scrollToIndex(activeRef.current + (event.deltaY > 0 ? 1 : -1));
      window.setTimeout(() => {
        wheelLock.current = false;
      }, 450);
    };
    root.addEventListener("wheel", onWheel, { passive: false });
    return () => root.removeEventListener("wheel", onWheel);
  }, [scrollToIndex]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "ArrowDown" || event.key === "PageDown") {
        event.preventDefault();
        scrollToIndex(activeRef.current + 1);
      } else if (event.key === "ArrowUp" || event.key === "PageUp") {
        event.preventDefault();
        scrollToIndex(activeRef.current - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [scrollToIndex]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const [portalReady, setPortalReady] = useState(false);
  useEffect(() => {
    setPortalReady(true);
  }, []);

  const backHref = back?.href ?? "/";
  const backLabel = back?.label ?? "Back";
  const atStart = active <= 0;
  const atEnd = exhausted && active >= items.length - 1;

  if (!portalReady) return null;

  return createPortal(
    <Box
      sx={{
        position: "fixed",
        inset: 0,
        zIndex: (theme) => theme.zIndex.modal + 2,
        bgcolor: "#000",
        display: "flex",
        justifyContent: "center",
        color: "common.white",
      }}
    >
      <Box
        sx={{
          position: "absolute",
          top: CT_SAFE_TOP,
          bottom: CT_SAFE_BOTTOM,
          "@media (max-width: 599.95px) and (orientation: portrait)": {
            top: PORTRAIT_ISLAND_TOP,
          },
          left: "50%",
          transform: "translateX(-50%)",
          width: "100%",
          maxWidth: { xs: "100%", sm: 420 },
        }}
      >
        <Box
          ref={scrollerRef}
          sx={{
            height: "100%",
            overflowY: "auto",
            scrollSnapType: "y mandatory",
            scrollbarWidth: "none",
            overscrollBehavior: "contain",
            "&::-webkit-scrollbar": { display: "none" },
          }}
        >
          {items.map((item, index) => (
            <Box
              key={item.id}
              data-short-slide
              data-index={index}
              sx={{
                position: "relative",
                height: "100%",
                scrollSnapAlign: "start",
                scrollSnapStop: "always",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                bgcolor: "#000",
              }}
            >
              {index === active ? (
                <ShortsEmbed videoId={item.id} title={item.title} />
              ) : (
                <Box
                  component="img"
                  src={item.thumbnailUrl}
                  alt=""
                  sx={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              )}
              <Box
                sx={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: 0,
                  px: 2,
                  pt: 6,
                  pb: 2,
                  background:
                    "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.78) 70%)",
                  pointerEvents: "none",
                }}
              >
                {item.title && item.title.trim().toLowerCase() !== "short" ? (
                  <Typography sx={{ color: "#fff", fontWeight: 700, lineHeight: 1.3 }}>
                    {item.title}
                  </Typography>
                ) : null}
                {item.channelId ? (
                  <Typography
                    component={Link}
                    href={`/channel/${encodeURIComponent(item.channelId)}`}
                    onClick={() => stopActiveWatchPlayer()}
                    sx={{
                      display: "inline-block",
                      mt: 0.5,
                      color: "#fff",
                      textDecoration: "none",
                      pointerEvents: "auto",
                      fontWeight: 600,
                    }}
                  >
                    {item.channelName}
                  </Typography>
                ) : (
                  <Typography sx={{ mt: 0.5, color: "#fff", fontWeight: 600 }}>
                    {item.channelName}
                  </Typography>
                )}
              </Box>
            </Box>
          ))}
        </Box>

        <IconButton
          component={Link}
          href={backHref}
          replace={replaceBack}
          aria-label={backLabel}
          onClick={() => stopActiveWatchPlayer()}
          sx={{
            position: "absolute",
            top: 8,
            left: 8,
            color: "#fff",
            bgcolor: "#1C1C1E",
            "&:hover": { bgcolor: "#1C1C1E" },
          }}
        >
          <ArrowBackIcon />
        </IconButton>
      </Box>

      <Box
        sx={{
          display: { xs: "none", sm: "flex" },
          position: "absolute",
          right: 24,
          top: 0,
          bottom: 0,
          flexDirection: "column",
          justifyContent: "center",
          gap: 1,
        }}
      >
        <IconButton
          aria-label="Previous short"
          disabled={atStart}
          onClick={() => {
            const item = itemsRef.current[active - 1];
            if (item) primeYouTubePlayback(item.id, playbackParams());
            scrollToIndex(active - 1);
          }}
          sx={{ color: "#fff", bgcolor: "#1C1C1E", "&:hover": { bgcolor: "#1C1C1E" } }}
        >
          <KeyboardArrowUpIcon />
        </IconButton>
        <IconButton
          aria-label="Next short"
          disabled={atEnd}
          onClick={() => {
            const item = itemsRef.current[active + 1];
            if (item) primeYouTubePlayback(item.id, playbackParams());
            scrollToIndex(active + 1);
          }}
          sx={{ color: "#fff", bgcolor: "#1C1C1E", "&:hover": { bgcolor: "#1C1C1E" } }}
        >
          <KeyboardArrowDownIcon />
        </IconButton>
      </Box>
    </Box>,
    document.body,
  );
}
