"use client";

import Grid from "@mui/material/Grid";

import { VideoCard } from "@/components/VideoCard";
import type { VideoSummary } from "@/components/VideoSummary";

export { VideoCard } from "@/components/VideoCard";

type VideoResultsGridProps = {
  videos: VideoSummary[];
  /** Denser 9:16 grid used by a channel Shorts tab. */
  shorts?: boolean;
  /** Passed through so a short opens that channel's queue. */
  shortsChannelId?: string;
};

export function VideoResultsGrid({
  videos,
  shorts = false,
  shortsChannelId,
}: VideoResultsGridProps) {
  return (
    <Grid container spacing={2.5}>
      {videos.map((video) => (
        <Grid
          key={video.id}
          size={
            shorts
              ? { xs: 6, sm: 4, md: 3, lg: 2 }
              : { xs: 12, sm: 6, md: 4, lg: 3 }
          }
        >
          <VideoCard video={video} shortsChannelId={shortsChannelId} />
        </Grid>
      ))}
    </Grid>
  );
}
