"use client";

import { useEffect, useState } from "react";

/**
 * Shown in the first HTML (the initial state is visible), then unmounted by
 * React once the page has painted. It is not deleted from outside the tree.
 */
export function BootSplash() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!visible) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const minHold = reduce ? 120 : 650;
    const maxHold = 4500;
    const started = performance.now();
    let frame = 0;

    const tick = () => {
      const elapsed = performance.now() - started;
      const main = document.querySelector("main");
      const painted = main != null && main.getClientRects().length > 0;
      if ((painted && elapsed >= minHold) || elapsed >= maxHold) {
        setVisible(false);
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);

    return () => window.cancelAnimationFrame(frame);
  }, [visible]);

  if (!visible) return null;

  return (
    <div id="ct-boot" role="status" aria-label="Loading CleanTube">
      <svg className="ct-boot-mark" viewBox="0 0 64 64" aria-hidden="true">
        <path
          className="ct-wave"
          d="M 6 42 C 14 36, 22 48, 30 42 S 46 36, 54 42"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          className="ct-wave-delay"
          d="M 8 48 C 16 44, 24 52, 32 48 S 48 44, 56 48"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M 24 14 L 24 38 L 42 26 Z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
      <div className="ct-boot-word">CleanTube</div>
      <div className="ct-boot-track" aria-hidden="true">
        <div className="ct-boot-bar" />
      </div>
    </div>
  );
}
