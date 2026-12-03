"use client";

import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import Link from "next/link";

import { ForYouVideoCardMenu } from "@/components/ForYouVideoCardMenu";
import type { VideoSummary } from "@/components/VideoSummary";
import { YouTubeThumbnailImage } from "@/components/YouTubeThumbnailImage";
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
          <Card variant="outlined" sx={{ borderRadius: 2, overflow: "hidden" }}>
            <CardActionArea
              component={Link}
              href={shortsPlayerHref(video.id, { fromForYou: true })}
              {...watchNavigationCaptureHandlers(video.id)}
              onPointerDown={() => {
                storeForYouShortsQueue(queue);
                watchNavigationCaptureHandlers(video.id).onPointerDown();
              }}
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
                <Chip
                  label="Short"
                  size="small"
                  sx={(theme) => ({
                    position: "absolute",
                    bottom: 8,
                    right: 8,
                    fontWeight: 600,
                    bgcolor: alpha(theme.palette.overlay, 0.82),
                    color: theme.palette.common.white,
                    "& .MuiChip-label": { px: 0.75 },
                  })}
                />
              </Box>
              <Typography
                variant="body2"
                sx={{
                  px: 1,
                  py: 1,
                  fontWeight: 600,
                  lineHeight: 1.3,
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {video.title}
              </Typography>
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
