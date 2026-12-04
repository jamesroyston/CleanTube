"use client";

import { useEffect } from "react";

/**
 * The boot splash is in the server HTML so it paints before React. Hide it
 * after the page is up, but leave the node in place. Removing it makes React
 * throw on the next navigation (`removeChild` on a node it still owns), which
 * is the full-screen "This page couldn't load" error.
 */
export function DismissBootSplash() {
  useEffect(() => {
    const el = document.getElementById("ct-boot");
    if (!el) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const minHold = reduce ? 120 : 650;
    const maxHold = 4500;
    const started = performance.now();
    let frame = 0;
    let hidden = false;

    const finish = () => {
      if (hidden) return;
      hidden = true;
      el.classList.add("ct-boot-out");
      el.setAttribute("aria-hidden", "true");
      const style = document.createElement("style");
      style.setAttribute("data-ct-boot-hide", "");
      style.textContent =
        "#ct-boot{visibility:hidden!important;pointer-events:none!important}";
      document.head.appendChild(style);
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
    };
  }, []);

  return null;
}
