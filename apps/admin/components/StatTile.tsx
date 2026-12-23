"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Card, textStyle, useScreenSize } from "@zenzoo/ui-web";
import { Children, type ReactNode } from "react";

/** A small labelled figure, with an optional line of context under it. */
export default function StatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
}) {
  const { colors, spacing } = useTheme();
  const isMobile = useScreenSize() === "mobile";
  return (
    <Card
      style={{
        minWidth: 0,
        ...(isMobile ? { padding: spacing[4], overflowWrap: "anywhere" } : null),
      }}
    >
      <div style={{ ...textStyle("caption"), color: colors.inkMuted, textTransform: "uppercase" }}>
        {label}
      </div>
      <div style={{ ...textStyle("title2"), color: colors.ink, marginTop: spacing[2] }}>
        {value}
      </div>
      {hint ? (
        <div style={{ ...textStyle("footnote"), color: colors.inkMuted, marginTop: spacing[1] }}>
          {hint}
        </div>
      ) : null}
    </Card>
  );
}

/** Lays StatTiles out in an even, wrapping row. */
export function StatRow({ children }: { children: ReactNode }) {
  const { spacing } = useTheme();
  const screen = useScreenSize();
  const isDesktop = screen === "desktop";
  // Tablet and phone: all the tiles on one line if they fit, otherwise two across, so a row of four
  // never leaves one on its own. Narrower than `oneLine`, the max() is huge, so 40% is used.
  const tiles = Children.toArray(children);
  const count = Math.min(tiles.length, 4);
  // An odd one out fills its line instead of leaving a gap beside it. Seven can also sit four and
  // three, so there the last takes two places: the whole line of two, or the rest of a line of four.
  const lastSpan = isDesktop
    ? null
    : tiles.length === 5 || (tiles.length === 3 && screen === "mobile")
      ? "1 / -1"
      : tiles.length === 7
        ? "span 2"
        : null;
  const oneLine = count * 200 + Math.max(count - 1, 0) * spacing[4];
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: isDesktop
          ? "repeat(auto-fit, minmax(200px, 1fr))"
          : `repeat(auto-fit, minmax(min(40%, max(200px, (${oneLine}px - 100%) * 999)), 1fr))`,
        gap: spacing[4],
      }}
    >
      {lastSpan ? (
        <>
          {tiles.slice(0, -1)}
          <div style={{ display: "grid", gridColumn: lastSpan }}>{tiles[tiles.length - 1]}</div>
        </>
      ) : (
        children
      )}
    </div>
  );
}
