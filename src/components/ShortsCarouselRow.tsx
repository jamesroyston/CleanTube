"use client";

import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Link from "next/link";
import { useEffect } from "react";

import { ForYouVideoCardMenu } from "@/components/ForYouVideoCardMenu";
import { ShortsCardCaption } from "@/components/ShortsCardCaption";
import type { VideoSummary } from "@/components/VideoSummary";
import { YouTubeThumbnailImage } from "@/components/YouTubeThumbnailImage";
import { beginShortPlayback, warmShortsPlayer } from "@/lib/shortsAutoplay";
import { shortsPlayerHref, storeForYouShortsQueue } from "@/lib/shortsQueue";
import { watchNavigationCaptureHandlers } from "@/lib/watchReturnNavigation";

const CARD_WIDTH = { xs: 148, sm: 168 };

type ShortsCarouselRowProps = {
  videos: VideoSummary[];
  ariaLabel?: string;
  forYouMenu?: boolean;
  onDismissFromForYou?: (videoId: string) => void;
};

export function ShortsCarouselRow({
  videos,
  ariaLabel,
  forYouMenu = false,
  onDismissFromForYou,
}: ShortsCarouselRowProps) {
  useEffect(() => {
    warmShortsPlayer();
  }, []);

  if (videos.length === 0) return null;

  const queue = videos.map((video) => ({
    id: video.id,
    title: video.title,
    channelName: video.channelName,
    thumbnailUrl: video.thumbnailUrl,
  }));

  return (
    <Box
      role="region"
      aria-label={ariaLabel}
      sx={{
        display: "flex",
        gap: 1.5,
        overflowX: "auto",
        overflowY: "hidden",
        WebkitOverflowScrolling: "touch",
        overscrollBehaviorX: "contain",
        scrollSnapType: "x proximity",
        touchAction: "pan-x pan-y",
        pb: 0.5,
        mx: { xs: -2, sm: 0 },
        px: { xs: 2, sm: 0 },
        scrollPaddingInline: { xs: 16, sm: 0 },
      }}
    >
      {videos.map((video) => (
        <Box
          key={video.id}
          sx={{
            flex: "0 0 auto",
            width: CARD_WIDTH,
            scrollSnapAlign: "start",
            position: "relative",
          }}
        >
          <Card variant="outlined" sx={{ borderRadius: "12px", overflow: "hidden" }}>
            <CardActionArea
              component={Link}
              href={shortsPlayerHref(video.id, { fromForYou: true })}
              {...watchNavigationCaptureHandlers(video.id)}
              onPointerDown={() => {
                storeForYouShortsQueue(queue);
                watchNavigationCaptureHandlers(video.id).onPointerDown();
              }}
              onClick={() => beginShortPlayback(video.id)}
              sx={{ touchAction: "manipulation" }}
            >
              <Box sx={{ position: "relative", aspectRatio: "9 / 16", bgcolor: "action.hover" }}>
                <YouTubeThumbnailImage
                  src={video.thumbnailUrl}
                  fallbacks={video.thumbnailFallbackUrls}
                  alt=""
                  fill
                  sizes="168px"
                  style={{ objectFit: "cover" }}
                />
                <ShortsCardCaption text={video.title} />
              </Box>
            </CardActionArea>
          </Card>
          {forYouMenu && onDismissFromForYou ? (
            <Box sx={{ position: "absolute", top: 8, right: 8, zIndex: 2 }}>
              <ForYouVideoCardMenu
                videoId={video.id}
                onDismiss={onDismissFromForYou}
              />
            </Box>
          ) : null}
        </Box>
      ))}
    </Box>
  );
}
