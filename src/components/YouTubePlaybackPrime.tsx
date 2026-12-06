"use client";

import { useEffect } from "react";

import { installYouTubePlaybackPrime } from "@/lib/primeYouTubePlayback";

import "lite-youtube-embed/src/lite-yt-embed.css";

/** Starts a YouTube player in the tap that opens a watch page or a short. */
export function YouTubePlaybackPrime() {
  useEffect(() => installYouTubePlaybackPrime(), []);
  return null;
}
