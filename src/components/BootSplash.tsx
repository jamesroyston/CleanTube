"use client";

import { useEffect, useState } from "react";

/**
 * A thin bar around the screen edge for the first paint only. It unmounts
 * once the page shell is on screen. It does not wait for feeds or skeletons.
 */
export function BootSplash() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!visible) return;

    const maxHold = 4000;
    const started = performance.now();
    let frame = 0;

    const ready = () =>
      document.querySelector("main, [data-boot-ready]") != null;

    const tick = () => {
      if (ready() || performance.now() - started >= maxHold) {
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
    <svg
      id="ct-boot"
      role="status"
      aria-label="Loading CleanTube"
      width="100%"
      height="100%"
    >
      <rect pathLength={100} />
    </svg>
  );
}
