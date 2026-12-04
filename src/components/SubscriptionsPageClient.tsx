"use client";

import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import { useMemo } from "react";

import { PullToRefresh } from "@/components/PullToRefresh";
import { useCloudLibrary } from "@/context/CloudLibraryContext";
import { useSavedChannels } from "@/context/SavedChannelsContext";
import { useCompactMainPaddingBottom } from "@/hooks/useAppShellViewport";
import { savedChannelBrowseHref } from "@/lib/savedChannelNavigation";
import { effectiveSavedChannelKind } from "@/types/savedChannel";

export function SubscriptionsPageClient() {
  const mainPaddingBottom = useCompactMainPaddingBottom(24);
  const { canPersistLibrary, refreshLibrary } = useCloudLibrary();
  const { channels } = useSavedChannels();
  const savedChannels = useMemo(
    () =>
      channels.filter(
        (channel) => effectiveSavedChannelKind(channel) === "saved_channel",
      ),
    [channels],
  );

  return (
    <PullToRefresh disabled={!canPersistLibrary} onRefresh={refreshLibrary}>
      <Container
        maxWidth="sm"
        component="main"
        sx={{ pt: 2, px: { xs: 2, sm: 3 }, pb: mainPaddingBottom ?? 3 }}
      >
        <Typography variant="h5" component="h1" sx={{ fontWeight: 600, mb: 2 }}>
          Subscriptions
        </Typography>
        {savedChannels.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            Save channels from a channel page to keep them here.
          </Typography>
        ) : (
          <Grid container spacing={1.5}>
            {savedChannels.map((channel) => (
              <Grid key={channel.id} size={{ xs: 6, sm: 4 }}>
                <Paper
                  component={Link}
                  href={savedChannelBrowseHref(channel)}
                  variant="outlined"
                  sx={{
                    p: 1.5,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 1,
                    textDecoration: "none",
                    color: "inherit",
                    minHeight: 88,
                  }}
                >
                  <Avatar src={channel.thumbnailUrl} sx={{ width: 48, height: 48 }}>
                    {channel.name.slice(0, 1).toUpperCase()}
                  </Avatar>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 600, textAlign: "center" }}
                    noWrap
                  >
                    {channel.name}
                  </Typography>
                </Paper>
              </Grid>
            ))}
          </Grid>
        )}
      </Container>
    </PullToRefresh>
  );
}
