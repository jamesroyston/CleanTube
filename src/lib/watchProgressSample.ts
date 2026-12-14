type PlayerResetCheck = {
  currentSeconds: number;
  lastRecordedSeconds: number;
  openedAtSeconds: number;
  seekLanded: boolean;
};

/**
 * YouTube can reset `getCurrentTime()` to the iframe's original `start`
 * parameter while the page is closing. `pagehide` is allowed to fire before
 * `visibilityState` changes, so this check must not depend on document
 * visibility.
 */
export function playerResetToOpenedPosition({
  currentSeconds,
  lastRecordedSeconds,
  openedAtSeconds,
  seekLanded,
}: PlayerResetCheck): boolean {
  return (
    !seekLanded &&
    openedAtSeconds > 5 &&
    lastRecordedSeconds > 5 &&
    Math.abs(currentSeconds - openedAtSeconds) < 3 &&
    Math.abs(lastRecordedSeconds - openedAtSeconds) > 15
  );
}
