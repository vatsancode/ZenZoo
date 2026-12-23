"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { textStyle } from "../internal/textStyle";
import { useScreenSize } from "../useScreenSize";

export interface TabItem {
  id: string;
  label: string;
}

export interface TabsProps {
  tabs: TabItem[];
  value: string;
  onChange: (id: string) => void;
  /** Label for the tab list, for screen readers. */
  "aria-label": string;
}

/**
 * A row of tabs sitting on a hairline. Render the matching panel yourself
 * with `role="tabpanel"` and `aria-labelledby={`tab-${id}`}`.
 */
export function Tabs({ tabs, value, onChange, ...aria }: TabsProps) {
  const { colors, spacing } = useTheme();
  const isDesktop = useScreenSize() === "desktop";

  // Small screens: whether there are more tabs past the right edge, which then fades to say so.
  const rowRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  function checkMore() {
    const row = rowRef.current;
    if (row) setMore(row.scrollLeft + row.clientWidth < row.scrollWidth - 1);
  }
  useEffect(() => {
    if (isDesktop) return;
    checkMore();
    window.addEventListener("resize", checkMore);
    return () => window.removeEventListener("resize", checkMore);
  }, [isDesktop, tabs]);

  // Keep the open tab in view, moving only the row, never the page.
  useEffect(() => {
    const row = rowRef.current;
    const tab = row?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (isDesktop || !row || !tab) return;
    const start = tab.getBoundingClientRect().left - row.getBoundingClientRect().left;
    const centred = start - (row.clientWidth - tab.offsetWidth) / 2;
    row.scrollBy({ left: centred, behavior: "smooth" });
  }, [isDesktop, value]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = tabs[(index + step + tabs.length) % tabs.length];
    if (!next) return;
    onChange(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  }

  return (
    <div
      ref={rowRef}
      role="tablist"
      aria-label={aria["aria-label"]}
      onScroll={isDesktop ? undefined : checkMore}
      style={{
        display: "flex",
        gap: isDesktop ? spacing[12] : spacing[6],
        borderBottom: `1px solid ${colors.border}`,
        // Too many to fit a small screen: swipe along them.
        ...(isDesktop
          ? null
          : {
              overflowX: "auto",
              scrollbarWidth: "none",
              maskImage: more
                ? `linear-gradient(to right, black calc(100% - ${spacing[10]}px), transparent)`
                : undefined,
            }),
      }}
    >
      {tabs.map((tab, index) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            style={{
              ...textStyle(active ? "headline" : "body"),
              background: "none",
              border: "none",
              borderBottom: `2px solid ${active ? colors.accent : "transparent"}`,
              // Over the hairline, except where the row scrolls and would cut it off.
              marginBottom: isDesktop ? -1 : 0,
              ...(isDesktop ? null : { flex: "none", whiteSpace: "nowrap" }),
              padding: `${spacing[4]}px 0`,
              color: active ? colors.ink : colors.inkMuted,
              cursor: "pointer",
            }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
