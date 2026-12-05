"use client";

import { useEffect, useState } from "react";

/**
 * Solid first-paint cover: red border glow and the mark in the center.
 * The background is opaque so the page underneath does not shimmer.
 * Unmounts once the page shell is on screen.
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
    <div
      id="ct-boot"
      role="status"
      aria-label="Loading CleanTube"
      style={{
        background: "var(--ct-boot-bg, #141416)",
        color: "var(--ct-boot-fg, #E8E8EA)",
      }}
    >
      <svg viewBox="0 0 64 64" width={72} height={72} aria-hidden="true">
        <path
          d="M 6 42 C 14 36, 22 48, 30 42 S 46 36, 54 42"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity={0.45}
        />
        <path
          d="M 8 48 C 16 44, 24 52, 32 48 S 48 44, 56 48"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          opacity={0.3}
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
    </div>
  );
}
