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

    const maxHold = 12000;
    const started = performance.now();
    let frame = 0;

    const tick = () => {
      const main = document.querySelector("main");
      const stillLoading = document.querySelector("[data-boot-pending]") != null;
      // `main` is in the first HTML, including while For You is still a
      // skeleton. Stay up until that loading marker is gone.
      if (main != null && !stillLoading) {
        setVisible(false);
        return;
      }
      if (performance.now() - started >= maxHold) {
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
        position: "fixed",
        inset: 0,
        zIndex: 5000,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        margin: 0,
        background: "var(--ct-boot-bg, #141416)",
        color: "var(--ct-boot-fg, #E8E8EA)",
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif',
      }}
    >
      <svg
        viewBox="0 0 64 64"
        width={72}
        height={72}
        aria-hidden="true"
      >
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
      <div style={{ fontSize: "1.05rem", fontWeight: 600, letterSpacing: "-0.02em" }}>
        CleanTube
      </div>
    </div>
  );
}
