"use client";

import { useEffect, useState } from "react";

/**
 * A 3px bar along the top edge for the first paint only. It is not a
 * full-screen layer: on iOS that made the page look like it was waving.
 * It unmounts once the page shell is on screen.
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

  return <div id="ct-boot" role="status" aria-label="Loading CleanTube" />;
}
