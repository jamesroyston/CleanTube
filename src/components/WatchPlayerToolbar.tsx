"use client";

import Forward10Icon from "@mui/icons-material/Forward10";
import PauseIcon from "@mui/icons-material/Pause";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import Replay10Icon from "@mui/icons-material/Replay10";
import VolumeOffIcon from "@mui/icons-material/VolumeOff";
import VolumeUpIcon from "@mui/icons-material/VolumeUp";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import type { RefObject } from "react";
import { useCallback, useEffect, useState } from "react";

import { isYoutubePlayerAttached } from "@/lib/youtubePlayer";
import {
  resolveLiteYoutubePlayer,
  SEEK_STEP_SEC,
  toggleMute,
  togglePlayPause,
  seekRelative,
} from "@/lib/youtubePlayerControls";

type WatchPlayerToolbarProps = {
  videoId: string;
  playerShellRef: RefObject<HTMLElement | null>;
  playerApiReady: boolean;
};

/** Comfortable tap targets — well above the 44px iOS minimum. */
const TOUCH_TARGET_SX = { width: 52, height: 52 } as const;

export function WatchPlayerToolbar({
  playerShellRef,
  playerApiReady,
}: WatchPlayerToolbarProps) {
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);

  const syncMute = useCallback(async () => {
    const player = await resolveLiteYoutubePlayer(playerShellRef.current);
    if (!player) return;
    try {
      setMuted(player.isMuted());
    } catch {
      setMuted(false);
    }
  }, [playerShellRef]);

  const withPlayer = useCallback(
    async (fn: (player: YT.Player) => void | Promise<void>) => {
      const player = await resolveLiteYoutubePlayer(playerShellRef.current);
      if (!player) return;
      await fn(player);
      void syncMute();
    },
    [playerShellRef, syncMute],
  );

  useEffect(() => {
    if (!playerApiReady) return;
    let cancelled = false;
    let player: YT.Player | null = null;
    const applyState = (state: number) => {
      if (state === YT.PlayerState.PLAYING || state === YT.PlayerState.BUFFERING) {
        setPlaying(true);
        return;
      }
      if (
        state === YT.PlayerState.PAUSED ||
        state === YT.PlayerState.ENDED ||
        state === YT.PlayerState.CUED ||
        state === YT.PlayerState.UNSTARTED
      ) {
        setPlaying(false);
      }
    };
    const onState = (event: YT.OnStateChangeEvent) => {
      applyState(event.data);
    };
    void (async () => {
      const resolved = await resolveLiteYoutubePlayer(playerShellRef.current);
      if (cancelled || !resolved) return;
      player = resolved;
      try {
        player.addEventListener("onStateChange", onState);
        applyState(player.getPlayerState());
      } catch {
        /* not ready */
      }
      try {
        setMuted(player.isMuted());
      } catch {
        setMuted(false);
      }
    })();
    return () => {
      cancelled = true;
      if (!isYoutubePlayerAttached(player)) return;
      try {
        player.removeEventListener("onStateChange", onState);
      } catch {
        /* already gone */
      }
    };
  }, [playerApiReady, playerShellRef]);

  return (
    <Stack
      direction="row"
      alignItems="center"
      justifyContent="center"
      spacing={2.5}
      sx={{
        mt: 2,
        mx: "auto",
        px: 2,
        py: 1,
        width: "fit-content",
        maxWidth: "100%",
        borderRadius: "999px",
        bgcolor: "fill",
        color: "text.primary",
      }}
    >
      <Tooltip title={`Back ${SEEK_STEP_SEC}s`}>
        <IconButton
          aria-label={`Back ${SEEK_STEP_SEC} seconds`}
          color="inherit"
          onClick={() => void withPlayer((p) => seekRelative(p, -SEEK_STEP_SEC))}
          sx={TOUCH_TARGET_SX}
        >
          <Replay10Icon />
        </IconButton>
      </Tooltip>

      <Tooltip title={playing ? "Pause" : "Play"}>
        <IconButton
          aria-label={playing ? "Pause" : "Play"}
          onClick={() => {
            setPlaying((isPlaying) => !isPlaying);
            void withPlayer((p) => togglePlayPause(p));
          }}
          sx={{
            width: 64,
            height: 64,
            bgcolor: "text.primary",
            color: "background.default",
            "&:hover": { bgcolor: "text.primary" },
          }}
        >
          {playing ? <PauseIcon /> : <PlayArrowIcon />}
        </IconButton>
      </Tooltip>

      <Tooltip title={`Forward ${SEEK_STEP_SEC}s`}>
        <IconButton
          aria-label={`Forward ${SEEK_STEP_SEC} seconds`}
          color="inherit"
          onClick={() => void withPlayer((p) => seekRelative(p, SEEK_STEP_SEC))}
          sx={TOUCH_TARGET_SX}
        >
          <Forward10Icon />
        </IconButton>
      </Tooltip>

      <Tooltip title={muted ? "Unmute" : "Mute"}>
        <IconButton
          aria-label={muted ? "Unmute" : "Mute"}
          aria-pressed={muted}
          color="inherit"
          onClick={() => void withPlayer((p) => toggleMute(p))}
          sx={TOUCH_TARGET_SX}
        >
          {muted ? <VolumeOffIcon /> : <VolumeUpIcon />}
        </IconButton>
      </Tooltip>
    </Stack>
  );
}
