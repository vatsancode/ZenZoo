"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { finishProgress, startProgress, subscribeProgress } from "../lib/navigationProgress";

/**
 * A thin bar across the top that crawls while a page change is under way, so a click on a link,
 * a table row or a button never looks like it did nothing. Starts on any link click here and on
 * `useNavigate().push`; ends when the address changes.
 */
export default function NavigationProgress() {
  const { colors } = useTheme();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  // A new run restarts the crawl from the left.
  const [run, setRun] = useState(0);

  useEffect(
    () =>
      subscribeProgress((running) => {
        if (running) {
          setRun((current) => current + 1);
          setPhase("running");
        } else {
          setPhase((current) => (current === "running" ? "done" : current));
        }
      }),
    [],
  );

  // The new page is showing.
  useEffect(() => {
    finishProgress();
  }, [pathname, search]);

  // Fade out after finishing.
  useEffect(() => {
    if (phase !== "done") return;
    const timer = setTimeout(() => setPhase("idle"), 450);
    return () => clearTimeout(timer);
  }, [phase]);

  // Clicks on ordinary links (sidebar, dashboard cards, "view all"...).
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Same page (or only the # part changing): nothing will load.
      if (url.pathname === window.location.pathname && url.search === window.location.search) {
        return;
      }
      startProgress();
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (phase === "idle") return null;

  return (
    <>
      <style>{`@keyframes zz-progress-crawl { from { width: 0 } to { width: 85% } }`}</style>
      <div
        key={run}
        role="progressbar"
        aria-label="Loading the next page"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          height: 3,
          zIndex: 10000,
          pointerEvents: "none",
          backgroundColor: colors.accent,
          ...(phase === "running"
            ? { animation: "zz-progress-crawl 12s cubic-bezier(0.1, 0.6, 0.2, 1) forwards" }
            : { width: "100%", opacity: 0, transition: "width 0.2s ease, opacity 0.3s ease 0.2s" }),
        }}
      />
    </>
  );
}
