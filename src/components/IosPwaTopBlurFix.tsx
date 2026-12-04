"use client";

import { useEffect } from "react";

let kickTimer = 0;

function isIosStandalone(): boolean {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    document.documentElement.dataset.appShell === "1";
  return ios && standalone;
}

/**
 * iOS 26/27 paints a blur across the top of an installed PWA. Sliding a fixed
 * panel in and back out, then leaving it off-screen, is the on-device
 * workaround that keeps that system blur from returning.
 */
export function kickIosPwaTopBlurFix(): void {
  if (typeof window === "undefined" || !isIosStandalone()) return;
  // Sliding the panel while the watch sheet is up covers the player and
  // brings the blur back over the video.
  if (document.documentElement.getAttribute("data-watch-sheet") === "1") return;

  let cover = document.getElementById("ct-ios-blur-cover");
  let panel = document.getElementById("ct-ios-blur-panel");
  if (!cover || !panel) {
    cover = document.createElement("div");
    cover.id = "ct-ios-blur-cover";
    panel = document.createElement("div");
    panel.id = "ct-ios-blur-panel";
    document.body.append(cover, panel);
  }

  window.clearTimeout(kickTimer);
  panel.style.transition = "none";
  panel.style.transform = "translateX(110%)";
  cover.style.display = "none";
  void panel.offsetWidth;
  panel.style.transition = "transform 0.3s";

  const coverEl = cover;
  const panelEl = panel;
  requestAnimationFrame(() => {
    coverEl.style.display = "block";
    panelEl.style.transform = "translateX(0%)";
    kickTimer = window.setTimeout(() => {
      coverEl.style.display = "none";
      panelEl.style.transform = "translateX(110%)";
    }, 500);
  });
}

export function IosPwaTopBlurFix() {
  useEffect(() => {
    const kick = () => {
      if (document.visibilityState === "hidden") return;
      kickIosPwaTopBlurFix();
    };
    kick();
    // iOS often paints the blur after the first frame, once the launch
    // screen is gone. A second pass catches that. Not on a loop.
    const later = window.setTimeout(kick, 700);
    window.addEventListener("pageshow", kick);
    document.addEventListener("visibilitychange", kick);
    return () => {
      window.clearTimeout(later);
      window.removeEventListener("pageshow", kick);
      document.removeEventListener("visibilitychange", kick);
    };
  }, []);
  return null;
}
