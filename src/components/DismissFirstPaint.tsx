"use client";

import { useLayoutEffect } from "react";

/**
 * The first-paint shell is raw HTML, so it can show before React loads.
 * Remove it once the real page has content. No animation: a sliding cover
 * was the gray wash over the screen.
 */
export function DismissFirstPaint() {
  useLayoutEffect(() => {
    const boot = document.getElementById("ct-first-paint");
    if (!boot) return;

    const reveal = () => {
      const main = document.querySelector("main");
      if (!main || main.childElementCount === 0) return false;
      boot.remove();
      return true;
    };

    if (reveal()) return;
    const observer = new MutationObserver(() => {
      if (reveal()) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  return null;
}
