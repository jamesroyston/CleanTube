"use client";

import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";

import type { VideoSummary } from "@/components/VideoSummary";
import { VideoCard } from "@/components/VideoResultsGrid";

const CARD_WIDTH = { xs: 280, sm: 300 };

/**
 * Cancel the page gutter so the scroller reaches the screen edge, and in
 * landscape the right-hand rail. The inline padding stays on this scroller:
 * the first card lines up with the section title, and the space after the
 * last card is the only thing keeping that card off the rail.
 *
 * Phone landscape is at least the `sm` breakpoint, where the container gutter
 * grows from 16px to 24px. Stopping the bleed at `sm` left that gutter as a
 * permanent gap on the rail's left.
 */
const CAROUSEL_EDGE = {
  mx: { xs: -2, sm: -3 },
  px: { xs: 2, sm: 3 },
} as const;

type VideoCarouselRowProps = {
  videos: VideoSummary[];
  /** Accessible name for the scroll region (e.g. section title). */
  ariaLabel?: string;
  /** Enable for-you dismiss menu on each card. */
  forYouMenu?: boolean;
  onDismissFromForYou?: (videoId: string) => void;
};

/**
 * Horizontal strip for For You subsections. Uses native touch scrolling (swipe)
 * with pan-x/pan-y so vertical page scroll works when a touch starts on a card.
 */
export function VideoCarouselRow({
  videos,
  ariaLabel,
  forYouMenu = false,
  onDismissFromForYou,
}: VideoCarouselRowProps) {
  if (videos.length === 0) return null;

  return (
    <Box
      role="region"
      aria-label={ariaLabel}
      sx={{
        display: "flex",
        gap: 2.5,
        overflowX: "auto",
        overflowY: "hidden",
        WebkitOverflowScrolling: "touch",
        overscrollBehaviorX: "contain",
        /** `proximity` (not `mandatory`) so a tap right after a swipe isn't swallowed by snap. */
        scrollSnapType: "x proximity",
        touchAction: "pan-x pan-y",
        pb: 0.5,
        ...CAROUSEL_EDGE,
        scrollPaddingInline: { xs: 16, sm: 24 },
      }}
    >
      {videos.map((video) => (
        <Box
          key={video.id}
          sx={{
            flex: "0 0 auto",
            width: CARD_WIDTH,
            scrollSnapAlign: "start",
            touchAction: "pan-x pan-y",
          }}
        >
          <VideoCard
            video={video}
            carousel
            forYouMenu={forYouMenu}
            onDismissFromForYou={onDismissFromForYou}
          />
        </Box>
      ))}
    </Box>
  );
}

/** Matches {@link VideoCard} layout: 16:9 thumb + title/channel lines. */
export function VideoCarouselCardSkeleton() {
  return (
    <Box
      sx={{
        flex: "0 0 auto",
        width: CARD_WIDTH,
        borderRadius: 1,
        border: 1,
        borderColor: "divider",
        overflow: "hidden",
        bgcolor: "background.paper",
      }}
    >
      <Skeleton variant="rectangular" sx={{ width: "100%", aspectRatio: "16 / 9" }} />
      <Stack spacing={0.75} sx={{ p: 1.5 }}>
        <Skeleton variant="text" width="95%" height={22} />
        <Skeleton variant="text" width="70%" height={18} />
        <Skeleton variant="text" width="45%" height={16} />
      </Stack>
    </Box>
  );
}

export function VideoCarouselRowSkeleton({ cardCount = 4 }: { cardCount?: number }) {
  return (
    <Box
      sx={{
        display: "flex",
        gap: 2.5,
        overflowX: "hidden",
        ...CAROUSEL_EDGE,
      }}
    >
      {Array.from({ length: cardCount }, (_, i) => (
        <VideoCarouselCardSkeleton key={i} />
      ))}
    </Box>
  );
}
