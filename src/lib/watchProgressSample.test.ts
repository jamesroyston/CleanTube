import assert from "node:assert/strict";
import test from "node:test";

import { playerResetToOpenedPosition } from "./watchProgressSample.ts";

test("keeps the sampled playhead when pagehide reports the iframe start", () => {
  assert.equal(
    playerResetToOpenedPosition({
      currentSeconds: 240,
      lastRecordedSeconds: 3_615,
      openedAtSeconds: 240,
      seekLanded: false,
    }),
    true,
  );
});

test("accepts a confirmed seek back to the iframe start", () => {
  assert.equal(
    playerResetToOpenedPosition({
      currentSeconds: 240,
      lastRecordedSeconds: 3_615,
      openedAtSeconds: 240,
      seekLanded: true,
    }),
    false,
  );
});

test("does not mistake ordinary playback for a player reset", () => {
  assert.equal(
    playerResetToOpenedPosition({
      currentSeconds: 3_615,
      lastRecordedSeconds: 3_614,
      openedAtSeconds: 240,
      seekLanded: false,
    }),
    false,
  );
});
