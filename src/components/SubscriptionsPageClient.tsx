"use client";

import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import Avatar from "@mui/material/Avatar";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import { useMemo, useState } from "react";

import { PullToRefresh } from "@/components/PullToRefresh";
import { useCloudLibrary } from "@/context/CloudLibraryContext";
import { useSavedChannels } from "@/context/SavedChannelsContext";
import { useCompactMainPaddingBottom } from "@/hooks/useAppShellViewport";
import { savedChannelBrowseHref } from "@/lib/savedChannelNavigation";
import { effectiveSavedChannelKind } from "@/types/savedChannel";

function compareChannelNames(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
}

/** Spaces and punctuation don't hide a concatenated channel name. */
function channelNameMatches(name: string, query: string): boolean {
  const foldedName = name.toLocaleLowerCase();
  const foldedQuery = query.trim().toLocaleLowerCase();
  if (!foldedQuery) return true;
  if (foldedName.includes(foldedQuery)) return true;
  const compactName = foldedName.replace(/[^\p{L}\p{N}]+/gu, "");
  const compactQuery = foldedQuery.replace(/[^\p{L}\p{N}]+/gu, "");
  return compactQuery.length > 0 && compactName.includes(compactQuery);
}

export function SubscriptionsPageClient() {
  const mainPaddingBottom = useCompactMainPaddingBottom(24);
  const { canPersistLibrary, refreshLibrary } = useCloudLibrary();
  const { channels } = useSavedChannels();
  const [filter, setFilter] = useState("");
  const savedChannels = useMemo(
    () =>
      channels
        .filter(
          (channel) => effectiveSavedChannelKind(channel) === "saved_channel",
        )
        .sort((a, b) => compareChannelNames(a.name, b.name)),
    [channels],
  );
  const visibleChannels = useMemo(
    () =>
      savedChannels.filter((channel) => channelNameMatches(channel.name, filter)),
    [savedChannels, filter],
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
          <>
            <TextField
              fullWidth
              size="small"
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Search channels"
              aria-label="Search channels"
              sx={{
                mb: 2,
                "& input::-webkit-search-decoration, & input::-webkit-search-cancel-button":
                  { display: "none" },
              }}
              slotProps={{
                htmlInput: { autoComplete: "off", enterKeyHint: "search" },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon color="action" fontSize="small" />
                    </InputAdornment>
                  ),
                  endAdornment: filter ? (
                    <InputAdornment position="end">
                      <IconButton
                        aria-label="Clear channel search"
                        edge="end"
                        size="small"
                        onClick={() => setFilter("")}
                      >
                        <CloseIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                },
              }}
            />
            {visibleChannels.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No channels match “{filter.trim()}”.
              </Typography>
            ) : (
              <Grid container spacing={1.5}>
                {visibleChannels.map((channel) => (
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
                      <Avatar
                        src={channel.thumbnailUrl}
                        sx={{ width: 48, height: 48 }}
                      >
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
          </>
        )}
      </Container>
    </PullToRefresh>
  );
}
