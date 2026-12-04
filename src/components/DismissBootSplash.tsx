"use client";

import { useEffect } from "react";

/**
 * The boot splash is plain HTML so it paints before React. Drop it once the
 * app has mounted, after a short hold so the mark is actually visible.
 */
export function DismissBootSplash() {
  useEffect(() => {
    const el = document.getElementById("ct-boot");
    if (!el) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const minHold = reduce ? 120 : 650;
    const maxHold = 4500;
    const started = performance.now();
    let removeTimer = 0;
    let frame = 0;

    const finish = () => {
      el.classList.add("ct-boot-out");
      removeTimer = window.setTimeout(() => el.remove(), 400);
    };

    const tick = () => {
      const elapsed = performance.now() - started;
      const main = document.querySelector("main");
      const painted = main != null && main.getClientRects().length > 0;
      if ((painted && elapsed >= minHold) || elapsed >= maxHold) {
        finish();
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(removeTimer);
    };
  }, []);

  return null;
}
