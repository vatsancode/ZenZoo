"use client";

import { useSyncExternalStore } from "react";

export type ScreenSize = "mobile" | "tablet" | "desktop";

// The same two widths are written out in apps/admin/app/app-shell.css, which can't read them from here.
const MOBILE = "(max-width: 767.98px)";
const TABLET = "(max-width: 1199.98px)";

function subscribe(onChange: () => void) {
  const queries = [window.matchMedia(MOBILE), window.matchMedia(TABLET)];
  queries.forEach((query) => query.addEventListener("change", onChange));
  return () => queries.forEach((query) => query.removeEventListener("change", onChange));
}

function read(): ScreenSize {
  if (window.matchMedia(MOBILE).matches) return "mobile";
  return window.matchMedia(TABLET).matches ? "tablet" : "desktop";
}

/**
 * Which of the three layouts fits the window. The server can't know, so it answers "desktop" and
 * the real size follows as soon as the page is live; use CSS for anything seen before that.
 */
export function useScreenSize(): ScreenSize {
  return useSyncExternalStore(subscribe, read, () => "desktop");
}
