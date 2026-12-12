"use client";

import { useLayoutEffect, useState } from "react";

/**
 * Painted with the first HTML, before the app bundle runs.
 * React owns this node. Hiding it by rendering null lets React remove it.
 * Deleting the element from the DOM directly crashes the next navigation.
 */
export function FirstPaintLogo() {
  const [visible, setVisible] = useState(true);

  useLayoutEffect(() => {
    setVisible(false);
  }, []);

  if (!visible) return null;

  return (
    <div id="ct-first-paint" role="status" aria-label="Loading CleanTube">
      <style
        dangerouslySetInnerHTML={{
          __html: `
#ct-first-paint{position:fixed;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;background:#141416;color:#f2f2f4;pointer-events:auto}
html[data-theme="light"] #ct-first-paint{background:#F2F2F7;color:#1c1c1e}
#ct-first-paint svg{width:72px;height:72px;overflow:visible}
@media (prefers-reduced-motion: no-preference) {
  #ct-first-paint .ct-wave{animation:ct-wave-pulse 2.8s ease-in-out infinite}
  #ct-first-paint .ct-wave-delay{animation:ct-wave-pulse 2.8s ease-in-out .35s infinite}
}
@keyframes ct-wave-pulse{0%,100%{transform:translateX(0);opacity:.85}50%{transform:translateX(1px);opacity:1}}
`,
        }}
      />
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path
          className="ct-wave"
          d="M 6 42 C 14 36, 22 48, 30 42 S 46 36, 54 42"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.45"
        />
        <path
          className="ct-wave-delay"
          d="M 8 48 C 16 44, 24 52, 32 48 S 48 44, 56 48"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.3"
        />
        <path
          d="M 24 14 L 24 38 L 42 26 Z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
