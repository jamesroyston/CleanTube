import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  decidePlaybackSample,
  durationForProgress,
  shouldAbandonFailedResume,
  shouldIgnoreSampleDuringResume,
} from "./watchProgressSample.ts";

describe("decidePlaybackSample", () => {
  it("stores the first real position", () => {
    const decision = decidePlaybackSample({
      currentSeconds: 4.2,
      lastAcceptedSeconds: -1,
      openStartSeconds: 0,
      pending: null,
      lifecycleFlush: false,
    });
    assert.equal(decision.acceptSeconds, 4);
    assert.equal(decision.pending, null);
  });

  it("follows normal playback", () => {
    const decision = decidePlaybackSample({
      currentSeconds: 41,
      lastAcceptedSeconds: 40,
      openStartSeconds: 0,
      pending: null,
      lifecycleFlush: false,
    });
    assert.equal(decision.acceptSeconds, 41);
    assert.equal(decision.seekLanded, false);
  });

  it("keeps the last position when the player reports 0", () => {
    const decision = decidePlaybackSample({
      currentSeconds: 0,
      lastAcceptedSeconds: 180,
      openStartSeconds: 0,
      pending: null,
      lifecycleFlush: true,
    });
    assert.equal(decision.acceptSeconds, 180);
  });

  it("ignores a one-off spike and then keeps following playback", () => {
    const spiked = decidePlaybackSample({
      currentSeconds: 400,
      lastAcceptedSeconds: 50,
      openStartSeconds: 0,
      pending: null,
      lifecycleFlush: false,
    });
    assert.equal(spiked.acceptSeconds, null);
    assert.deepEqual(spiked.pending, { seconds: 400 });

    const settled = decidePlaybackSample({
      currentSeconds: 51,
      lastAcceptedSeconds: 50,
      openStartSeconds: 0,
      pending: spiked.pending,
      lifecycleFlush: false,
    });
    assert.equal(settled.acceptSeconds, 51);
    assert.equal(settled.pending, null);
  });

  it("stores a rewind once the new position stays", () => {
    const first = decidePlaybackSample({
      currentSeconds: 90,
      lastAcceptedSeconds: 300,
      openStartSeconds: 40,
      pending: null,
      lifecycleFlush: false,
    });
    assert.equal(first.acceptSeconds, null);

    const landed = decidePlaybackSample({
      currentSeconds: 91,
      lastAcceptedSeconds: 300,
      openStartSeconds: 40,
      pending: first.pending,
      lifecycleFlush: false,
    });
    assert.equal(landed.acceptSeconds, 91);
    assert.equal(landed.seekLanded, true);
  });

  it("stores a small scrub immediately", () => {
    const decision = decidePlaybackSample({
      currentSeconds: 70,
      lastAcceptedSeconds: 60,
      openStartSeconds: 0,
      pending: null,
      lifecycleFlush: false,
    });
    assert.equal(decision.acceptSeconds, 70);
    assert.equal(decision.seekLanded, true);
  });

  it("keeps a later position when hide snaps back to the open timestamp", () => {
    const decision = decidePlaybackSample({
      currentSeconds: 120,
      lastAcceptedSeconds: 300,
      openStartSeconds: 120,
      pending: null,
      lifecycleFlush: true,
    });
    assert.equal(decision.acceptSeconds, 300);
    assert.equal(decision.seekLanded, false);
  });

  it("keeps a seek to the open timestamp when that read already landed", () => {
    const decision = decidePlaybackSample({
      currentSeconds: 120,
      lastAcceptedSeconds: 300,
      openStartSeconds: 120,
      pending: { seconds: 120 },
      lifecycleFlush: true,
    });
    assert.equal(decision.acceptSeconds, 120);
    assert.equal(decision.seekLanded, true);
  });

  it("stores the real clock when playback continued until hide", () => {
    const decision = decidePlaybackSample({
      currentSeconds: 86,
      lastAcceptedSeconds: 40,
      openStartSeconds: 0,
      pending: null,
      lifecycleFlush: true,
    });
    assert.equal(decision.acceptSeconds, 86);
    assert.equal(decision.seekLanded, true);
  });

  it("stores the last position when hide cannot read the clock", () => {
    const decision = decidePlaybackSample({
      currentSeconds: null,
      lastAcceptedSeconds: 55,
      openStartSeconds: 10,
      pending: { seconds: 400 },
      lifecycleFlush: true,
    });
    assert.equal(decision.acceptSeconds, 55);
    assert.equal(decision.pending, null);
  });
});

describe("durationForProgress", () => {
  it("drops a duration behind the playhead", () => {
    assert.equal(durationForProgress(12, 180), undefined);
  });

  it("keeps a real duration", () => {
    assert.equal(durationForProgress(600.8, 180), 600);
  });
});

describe("resume seek gating", () => {
  it("ignores the opening frame while a resume seek is outstanding", () => {
    assert.equal(
      shouldIgnoreSampleDuringResume({
        currentSeconds: 2,
        resumeTargetSeconds: 600,
      }),
      true,
    );
  });

  it("does not ignore the clock once resume has landed", () => {
    assert.equal(
      shouldIgnoreSampleDuringResume({
        currentSeconds: 602,
        resumeTargetSeconds: 600,
      }),
      false,
    );
  });

  it("abandons resume after watching away from the old checkpoint", () => {
    assert.equal(
      shouldAbandonFailedResume({
        currentSeconds: 25,
        resumeTargetSeconds: 600,
        watchedAwayMs: 1_500,
      }),
      true,
    );
  });

  it("keeps trying resume while the clock is still near the start", () => {
    assert.equal(
      shouldAbandonFailedResume({
        currentSeconds: 3,
        resumeTargetSeconds: 600,
        watchedAwayMs: 5_000,
      }),
      false,
    );
  });
});
