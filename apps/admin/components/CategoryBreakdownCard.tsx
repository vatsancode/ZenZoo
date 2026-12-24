"use client";

import { chartCategorical, useTheme } from "@zenzoo/design-tokens";
import { Card, textStyle, useScreenSize } from "@zenzoo/ui-web";
import { addQuantities } from "@zenzoo/pricing";
import Link from "next/link";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { formatPrice } from "../lib/stock-display";
import { useNavigate } from "../lib/useNavigate";

/** One category: what it brought in or cost, and optionally how many units. */
export interface CategoryAmount {
  name: string;
  amount: number;
  units?: number;
  /** Where clicking the category goes: the list of what makes it up. */
  href?: string;
}

const SIZE = 232;
const THICKNESS = 30;
// A small gap of surface between slices, in degrees, so neighbours never touch.
const GAP_DEGREES = 1.4;

/** An arc of a ring between two angles (degrees from 12 o'clock, clockwise). */
function arc(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  start: number,
  end: number,
): string {
  const point = (radius: number, angle: number) => {
    const rad = ((angle - 90) * Math.PI) / 180;
    return [cx + radius * Math.cos(rad), cy + radius * Math.sin(rad)] as const;
  };
  const [x1, y1] = point(outer, start);
  const [x2, y2] = point(outer, end);
  const [x3, y3] = point(inner, end);
  const [x4, y4] = point(inner, start);
  const large = end - start > 180 ? 1 : 0;
  return `M${x1},${y1} A${outer},${outer} 0 ${large} 1 ${x2},${y2} L${x3},${y3} A${inner},${inner} 0 ${large} 0 ${x4},${y4} Z`;
}

/** A line of the list: a link when the category leads somewhere, plain otherwise. */
function Row({
  href,
  onHover,
  style,
  children,
}: {
  href?: string;
  onHover: (over: boolean) => void;
  style: CSSProperties;
  children: ReactNode;
}) {
  const shared = {
    onPointerEnter: () => onHover(true),
    onPointerLeave: () => onHover(false),
  };
  return href ? (
    <Link
      href={href}
      {...shared}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      style={{ ...style, textDecoration: "none" }}
    >
      {children}
    </Link>
  ) : (
    <div {...shared} style={style}>
      {children}
    </div>
  );
}

/**
 * Where sales come from, by category, as two cards: a donut for the shape of it on the left, and
 * on the right the full list - one line per category with its quantity, money and share - so
 * nothing depends on reading the slices. The centre of the donut shows the total, or the slice hovered.
 */
export default function CategoryBreakdownCard({
  rows,
  periodLabel,
  emptyText,
  title = "Sales by category",
  hint = "After returns and discounts,",
  totalLabel = "Total revenue",
  amountLabel = "REVENUE",
  colors: sliceColors,
}: {
  rows: CategoryAmount[];
  title?: string;
  /** Shown before the period under the title. */
  hint?: string;
  totalLabel?: string;
  amountLabel?: string;
  /** The slice colours, biggest first; defaults to the shared chart palette. */
  colors?: readonly string[];
  periodLabel: string;
  /** Shown when there are no rows. */
  emptyText: string;
}) {
  const { colors, name: themeName, radius, spacing } = useTheme();
  const screen = useScreenSize();
  const isDesktop = screen === "desktop";
  const isMobile = screen === "mobile";
  const router = useNavigate();
  const [hover, setHover] = useState<string | null>(null);
  const cardStyle = isMobile ? { padding: spacing[4] } : undefined;

  const palette = sliceColors ?? chartCategorical[themeName];
  const sorted = useMemo(() => [...rows].sort((a, b) => b.amount - a.amount), [rows]);
  const positive = sorted.filter((row) => row.amount > 0);
  const total = positive.reduce((sum, row) => sum + row.amount, 0);
  const grandTotal = rows.reduce((sum, row) => sum + row.amount, 0);
  const totalUnits = addQuantities(...rows.map((row) => row.units ?? 0));

  // The first slots get a hue each; the rest are one neutral slice, still itemised in the list.
  const slices = positive.slice(0, palette.length).map((row, index) => ({
    key: row.name,
    label: row.name,
    value: row.amount,
    color: palette[index] ?? colors.inkFaint,
    href: row.href,
  }));
  const restValue = positive.slice(palette.length).reduce((sum, row) => sum + row.amount, 0);
  if (restValue > 0) {
    slices.push({
      key: "__rest",
      label: "Everything else",
      value: restValue,
      color: colors.inkFaint,
      href: undefined,
    });
  }
  const colorOf = (name: string) =>
    slices.find((slice) => slice.key === name)?.color ?? colors.inkFaint;

  const cx = SIZE / 2;
  let cursor = 0;
  const paths = slices.map((slice) => {
    const sweep = total > 0 ? (slice.value / total) * 360 : 0;
    const start = cursor;
    cursor += sweep;
    // A lone slice is a full ring; leave no gap to open it.
    const gap = slices.length > 1 ? GAP_DEGREES : 0;
    return {
      ...slice,
      d:
        sweep >= 359.9
          ? `${arc(cx, cx, SIZE / 2 - 2, SIZE / 2 - 2 - THICKNESS, 0, 180)} ${arc(cx, cx, SIZE / 2 - 2, SIZE / 2 - 2 - THICKNESS, 180, 359.99)}`
          : arc(
              cx,
              cx,
              SIZE / 2 - 2,
              SIZE / 2 - 2 - THICKNESS,
              start + gap / 2,
              start + sweep - gap / 2,
            ),
      share: total > 0 ? Math.round((slice.value / total) * 1000) / 10 : 0,
    };
  });

  // Which slice a hovered row or slice points at: its own, or the grey one for categories past the palette.
  const activeKey =
    hover === null
      ? null
      : slices.some((slice) => slice.key === hover)
        ? hover
        : restValue > 0
          ? "__rest"
          : null;
  const activePath = paths.find((path) => path.key === activeKey);
  const hoveredRow =
    hover !== null && hover !== "__rest" ? rows.find((row) => row.name === hover) : undefined;
  const centreLabel =
    hover === "__rest" ? "Everything else" : hoveredRow ? hoveredRow.name : totalLabel;
  const centreValue = hover === "__rest" ? restValue : hoveredRow ? hoveredRow.amount : grandTotal;
  const centreNote =
    hover === null
      ? periodLabel
      : activePath && centreValue > 0
        ? hoveredRow && activeKey === "__rest"
          ? "Part of everything else"
          : `${activePath.share}% of the total`
        : "No share";

  const shareOf = (row: CategoryAmount) =>
    total > 0 && row.amount > 0 ? Math.round((row.amount / total) * 1000) / 10 : 0;

  const showUnits = rows.some((row) => row.units !== undefined);
  // One line per category: name, quantity (when there is one), money, share.
  const columns = isMobile
    ? `minmax(0, 1fr) ${showUnits ? "40px " : ""}auto 48px`
    : `minmax(0, 1.6fr) ${showUnits ? "72px " : ""}minmax(96px, 1fr) 64px`;
  const line = {
    display: "grid",
    gridTemplateColumns: columns,
    columnGap: spacing[4],
    alignItems: "center",
    minHeight: 48,
  } as const;
  const right = { textAlign: "right", whiteSpace: "nowrap" } as const;

  if (rows.length === 0) {
    return (
      <Card style={cardStyle}>
        <div style={{ ...textStyle("headline"), color: colors.ink }}>{title}</div>
        <div style={{ ...textStyle("callout"), color: colors.inkMuted, marginTop: spacing[3] }}>
          {emptyText}
        </div>
      </Card>
    );
  }

  return (
    <Card style={cardStyle}>
      <div style={{ marginBottom: spacing[6] }}>
        <div style={{ ...textStyle("headline"), color: colors.ink }}>{title}</div>
        <div style={{ ...textStyle("footnote"), color: colors.inkMuted, marginTop: spacing[1] }}>
          {hint} {periodLabel}
        </div>
      </div>
      <div
        style={{
          // Off desktop the list goes under the donut.
          display: "grid",
          gridTemplateColumns: isDesktop ? "auto minmax(0, 1fr)" : "minmax(0, 1fr)",
          gap: isMobile ? spacing[5] : spacing[8],
          alignItems: "center",
          justifyItems: isDesktop ? "stretch" : "center",
        }}
      >
        <div style={{ position: "relative", width: SIZE, height: SIZE }}>
          <svg width={SIZE} height={SIZE} role="img" aria-label={title}>
            {total > 0 ? (
              paths.map((path) => (
                <path
                  key={path.key}
                  d={path.d}
                  fill={path.color}
                  fillRule="evenodd"
                  opacity={activeKey === null || activeKey === path.key ? 1 : 0.4}
                  onPointerEnter={() => setHover(path.key)}
                  onPointerLeave={() => setHover(null)}
                  // The row beside it is a real link, so keyboards and screen readers have that.
                  onClick={path.href ? () => router.push(path.href!) : undefined}
                  style={{
                    transition: "opacity 120ms ease",
                    cursor: path.href ? "pointer" : "default",
                  }}
                >
                  <title>{`${path.label}: ${formatPrice(path.value)} (${path.share}%)`}</title>
                </path>
              ))
            ) : (
              <circle
                cx={cx}
                cy={cx}
                r={SIZE / 2 - 2 - THICKNESS / 2}
                fill="none"
                stroke={colors.surfaceSunken}
                strokeWidth={THICKNESS}
              />
            )}
          </svg>
          <div
            style={{
              position: "absolute",
              inset: THICKNESS + 12,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              gap: spacing[1],
              pointerEvents: "none",
            }}
          >
            <span style={{ ...textStyle("footnote"), color: colors.inkMuted }}>{centreLabel}</span>
            <span style={{ ...textStyle("title2"), color: colors.ink }}>
              {formatPrice(centreValue)}
            </span>
            <span style={{ ...textStyle("footnote"), color: colors.inkMuted }}>{centreNote}</span>
          </div>
        </div>
        <div style={{ width: "100%", minWidth: 0 }}>
          {/* Scrolls on its own once there are more categories than fit. */}
          <div
            style={{
              maxHeight: SIZE + spacing[10],
              overflowY: "auto",
              scrollbarWidth: "thin",
              scrollbarColor: `${colors.border} transparent`,
            }}
          >
            <div
              style={{
                ...line,
                minHeight: 0,
                paddingBottom: spacing[2],
                ...textStyle("caption"),
                color: colors.inkMuted,
                position: "sticky",
                top: 0,
                zIndex: 1,
                backgroundColor: colors.surfaceRaised,
              }}
            >
              <span>CATEGORY</span>
              {showUnits ? <span style={right}>QTY</span> : null}
              <span style={right}>{amountLabel}</span>
              <span style={right}>SHARE</span>
            </div>
            {sorted.map((row) => {
              const share = shareOf(row);
              return (
                <Row
                  key={row.name}
                  href={row.href}
                  onHover={(over) => setHover(over ? row.name : null)}
                  style={{
                    ...line,
                    borderTop: `1px solid ${colors.border}`,
                    backgroundColor: hover === row.name ? colors.surfaceSunken : "transparent",
                    transition: "background-color 120ms ease",
                  }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: spacing[3],
                      minWidth: 0,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 10,
                        height: 10,
                        flex: "none",
                        borderRadius: radius.full,
                        backgroundColor: colorOf(row.name),
                      }}
                    />
                    <span
                      style={{
                        ...textStyle("body"),
                        color: colors.ink,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {row.name}
                    </span>
                  </span>
                  {showUnits ? (
                    <span style={{ ...right, ...textStyle("data"), color: colors.inkMuted }}>
                      {row.units}
                    </span>
                  ) : null}
                  <span style={{ ...right, ...textStyle("data"), color: colors.ink }}>
                    {formatPrice(row.amount)}
                  </span>
                  <span style={{ ...right, ...textStyle("data"), color: colors.inkMuted }}>
                    {share > 0 ? `${share}%` : "-"}
                  </span>
                </Row>
              );
            })}
            <div
              style={{
                ...line,
                borderTop: `1px solid ${colors.border}`,
                position: "sticky",
                bottom: 0,
                backgroundColor: colors.surfaceRaised,
              }}
            >
              <span style={{ ...textStyle("bodyMedium"), color: colors.ink }}>Total</span>
              {showUnits ? (
                <span style={{ ...right, ...textStyle("data"), color: colors.inkMuted }}>
                  {totalUnits}
                </span>
              ) : null}
              <span style={{ ...right, ...textStyle("data"), color: colors.ink }}>
                {formatPrice(grandTotal)}
              </span>
              <span />
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
