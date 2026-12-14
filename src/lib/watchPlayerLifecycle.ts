/** Active watch player: flush and stop on navigate-away, release on unmount. */
let activeStop: (() => void) | null = null;

export function registerWatchPlayerStop(stop: () => void): () => void {
  activeStop = stop;
  return () => {
    if (activeStop === stop) activeStop = null;
  };
}

/** Persist the playhead and silence playback before the route changes. */
export function stopActiveWatchPlayer(): void {
  activeStop?.();
}
