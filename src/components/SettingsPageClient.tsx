"use client";

import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListSubheader from "@mui/material/ListSubheader";
import Paper from "@mui/material/Paper";
import Switch from "@mui/material/Switch";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";

import { MobilePageHeader } from "@/components/MobilePageHeader";
import {
  useThemeMode,
  useWatchCommentsVisible,
  useWatchNarrowPlayerLayout,
  useWatchUpNextVisible,
} from "@/app/providers";
import { useCloudLibrary } from "@/context/CloudLibraryContext";
import { useCompactMainPaddingBottom } from "@/hooks/useAppShellViewport";
import type { ThemePreference } from "@/lib/themePersistence";

const APPEARANCE_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function SettingsPageClient({ embedded = false }: { embedded?: boolean }) {
  const mainPaddingBottom = useCompactMainPaddingBottom(24);
  const { preference, setPreference } = useThemeMode();
  const { visible: commentsVisible, setWatchCommentsVisible } =
    useWatchCommentsVisible();
  const { visible: upNextVisible, setWatchUpNextVisible } =
    useWatchUpNextVisible();
  const { enabled: narrowPlayerLayout, setWatchNarrowPlayerLayout } =
    useWatchNarrowPlayerLayout();
  const { canPersistLibrary } = useCloudLibrary();

  return (
    <Box
      sx={{
        width: "100%",
        maxWidth: embedded ? "none" : 480,
        mx: "auto",
        pb: embedded ? 1 : (mainPaddingBottom ?? 3),
      }}
    >
      {embedded ? null : (
        <MobilePageHeader
          title="Settings"
          backHref="/account"
          backLabel="Back to account"
        />
      )}

      <ListSubheader disableSticky component="div" sx={{ px: embedded ? 0 : 2 }}>
        Appearance
      </ListSubheader>
      <ToggleButtonGroup
        exclusive
        fullWidth
        value={preference}
        onChange={(_, next: ThemePreference | null) => {
          if (next) setPreference(next);
        }}
        aria-label="Appearance"
        sx={{
          mb: 1,
          "& .MuiToggleButton-root": {
            textTransform: "none",
            fontWeight: 600,
            color: "text.secondary",
            borderColor: "divider",
          },
          "& .MuiToggleButton-root.Mui-selected": {
            color: "text.primary",
            bgcolor: "fill",
            "&:hover": { bgcolor: "fill" },
          },
        }}
      >
        {APPEARANCE_OPTIONS.map((option) => (
          <ToggleButton key={option.value} value={option.value}>
            {option.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 3, px: embedded ? 0 : 2 }}>
        System follows the device appearance, including changes made in iOS Settings.
      </Typography>

      <ListSubheader disableSticky component="div" sx={{ px: embedded ? 0 : 2 }}>
        Watch page
      </ListSubheader>
      <Paper variant="outlined" sx={{ mb: 3, overflow: "hidden" }}>
        <List disablePadding>
          <ListItem sx={{ px: 2, py: 1.5, alignItems: "flex-start" }}>
            <FormControlLabel
              sx={{
                m: 0,
                width: "100%",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 1,
              }}
              label={
                <Box sx={{ pr: 1, pt: 0.25 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Related videos column
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Up next rail (loads only when on)
                  </Typography>
                </Box>
              }
              labelPlacement="start"
              control={
                <Switch
                  size="small"
                  checked={upNextVisible}
                  onChange={(_, v) => setWatchUpNextVisible(v)}
                  inputProps={{ "aria-label": "Show related videos column" }}
                />
              }
            />
          </ListItem>
          <Divider component="li" />
          <ListItem sx={{ px: 2, py: 1.5, alignItems: "flex-start" }}>
            <FormControlLabel
              sx={{
                m: 0,
                width: "100%",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 1,
              }}
              label={
                <Box sx={{ pr: 1, pt: 0.25 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Narrow player layout
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Keeps a narrower video on large screens when Up next is off
                  </Typography>
                </Box>
              }
              labelPlacement="start"
              control={
                <Switch
                  size="small"
                  checked={narrowPlayerLayout}
                  onChange={(_, v) => setWatchNarrowPlayerLayout(v)}
                  inputProps={{ "aria-label": "Narrow player layout on watch" }}
                />
              }
            />
          </ListItem>
          <Divider component="li" />
          <ListItem sx={{ px: 2, py: 1.5, alignItems: "flex-start" }}>
            <FormControlLabel
              sx={{
                m: 0,
                width: "100%",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 1,
              }}
              label={
                <Box sx={{ pr: 1, pt: 0.25 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Comments
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Loads only when on (faster watch page when off)
                  </Typography>
                </Box>
              }
              labelPlacement="start"
              control={
                <Switch
                  size="small"
                  checked={commentsVisible}
                  onChange={(_, v) => setWatchCommentsVisible(v)}
                  inputProps={{ "aria-label": "Show comments on watch" }}
                />
              }
            />
          </ListItem>
        </List>
      </Paper>

      <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
        {canPersistLibrary
          ? "Your library is saved to your account and syncs across devices."
          : "History, Watch Later, saved channels, and pinned searches require signing in."}
      </Typography>
    </Box>
  );
}
