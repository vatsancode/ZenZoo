"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Card, IconButton, Input, textStyle, useScreenSize } from "@zenzoo/ui-web";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  lineDiscount,
  lineGstLabels,
  lineNet,
  lineProfit,
  type CartLine,
  type DiscountType,
} from "../sales/sales";
import { formatPrice } from "../../lib/stock-display";
import InfoTip from "../../components/InfoTip";
import ProfitBreakdown from "./ProfitBreakdown";
import { addQuantities } from "@zenzoo/pricing";
import QuantityStepper from "./QuantityStepper";

/** A rupee / percent toggle that sits beside a discount box. */
export function UnitToggle({
  type,
  onChange,
}: {
  type: DiscountType;
  onChange: (type: DiscountType) => void;
}) {
  const { colors, radius, spacing } = useTheme();
  return (
    <button
      type="button"
      aria-label={
        type === "amount"
          ? "Discount in rupees. Switch to percent"
          : "Discount in percent. Switch to rupees"
      }
      onClick={() => onChange(type === "amount" ? "percent" : "amount")}
      style={{
        ...textStyle("bodyMedium"),
        width: 40,
        height: 36,
        flex: "none",
        border: `1px solid ${colors.border}`,
        borderRadius: radius.full,
        background: "transparent",
        color: colors.ink,
        cursor: "pointer",
        padding: `0 ${spacing[1]}px`,
      }}
    >
      {type === "amount" ? "₹" : "%"}
    </button>
  );
}

interface PosLinesProps {
  lines: CartLine[];
  onLineChange: (sku: string, patch: Partial<CartLine>) => void;
  onRemove: (sku: string) => void;
  onClear: () => void;
}

// Columns: item, quantity, price, discount, total, remove.
const COLUMNS = "minmax(0, 1fr) 128px 96px 160px 112px 36px";
// Narrower than this and the columns above leave the item name too little room to read.
const COLUMNS_MIN_WIDTH = 784;
// Tablet, phone, or a narrow cart on a laptop: each item is a small block, its name and price above its quantity and discount.
const COMPACT_COLUMNS = "minmax(0, 1fr) auto 32px";
const COMPACT_AREAS = `"item total remove" "price total remove" "qty discount discount"`;

/** Everything in the sale so far, one row per item, with its quantity and its own discount. */
export default function PosLines({ lines, onLineChange, onRemove, onClear }: PosLinesProps) {
  const { colors, radius, spacing } = useTheme();
  const smallScreen = useScreenSize() !== "desktop";
  // The cart's own width decides, not just the screen's: the side menu and the bill share the line.
  const headerRef = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const measure = () => setNarrow(header.clientWidth < COLUMNS_MIN_WIDTH);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  const compact = smallScreen || narrow;
  const [hovered, setHovered] = useState<string | null>(null);
  // Where a cell sits in the compact block; in the table it just follows the columns.
  const area = (name: string) => (compact ? name : undefined);
  // The same for a wrapper only the compact block needs: in the table it steps out of the way.
  const cell = (name: string): CSSProperties =>
    compact ? { gridArea: name } : { display: "contents" };
  const units = addQuantities(...lines.map((line) => line.quantity));

  return (
    <Card style={smallScreen ? { padding: spacing[4] } : undefined}>
      <div
        ref={headerRef}
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          marginBottom: spacing[5],
        }}
      >
        <div style={{ ...textStyle("headline"), color: colors.ink }}>
          Cart
          {lines.length > 0 ? (
            <span
              style={{ ...textStyle("footnote"), color: colors.inkMuted, marginLeft: spacing[3] }}
            >
              {lines.length} {lines.length === 1 ? "item" : "items"} · {units}{" "}
              {units === 1 ? "unit" : "units"}
            </span>
          ) : null}
        </div>
        {lines.length > 0 ? (
          <button
            type="button"
            onClick={onClear}
            style={{
              ...textStyle("bodyMedium"),
              padding: 0,
              border: "none",
              background: "transparent",
              color: colors.inkMuted,
              cursor: "pointer",
            }}
          >
            Clear cart
          </button>
        ) : null}
      </div>

      {lines.length === 0 ? (
        <div
          style={{
            ...textStyle("callout"),
            color: colors.inkMuted,
            textAlign: "center",
            padding: `${spacing[12]}px ${spacing[4]}px`,
            backgroundColor: colors.surfaceSunken,
            borderRadius: radius.lg,
          }}
        >
          Nothing in the cart yet. Scan a barcode or search above to add the first item.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: spacing[1] }}>
          <div
            style={{
              display: compact ? "none" : "grid",
              gridTemplateColumns: COLUMNS,
              columnGap: spacing[3],
              padding: `0 ${spacing[4]}px ${spacing[2]}px`,
              ...textStyle("caption"),
              color: colors.inkMuted,
            }}
          >
            <span>ITEM</span>
            <span>QTY</span>
            <span>PRICE</span>
            <span>DISCOUNT</span>
            <span style={{ textAlign: "right" }}>TOTAL</span>
            <span />
          </div>

          {lines.map((line, index) => {
            const off = lineDiscount(line);
            return (
              <div
                key={line.sku}
                onMouseEnter={() => setHovered(line.sku)}
                onMouseLeave={() =>
                  setHovered((current) => (current === line.sku ? null : current))
                }
                style={{
                  display: "grid",
                  gridTemplateColumns: COLUMNS,
                  columnGap: spacing[3],
                  alignItems: "center",
                  minHeight: 72,
                  padding: `${spacing[3]}px ${spacing[4]}px`,
                  borderRadius: radius.lg,
                  backgroundColor:
                    hovered === line.sku
                      ? `color-mix(in srgb, ${colors.ink} 5%, transparent)`
                      : "transparent",
                  transition: "background-color 120ms ease",
                  ...(compact
                    ? {
                        gridTemplateColumns: COMPACT_COLUMNS,
                        gridTemplateAreas: COMPACT_AREAS,
                        columnGap: spacing[2],
                        rowGap: spacing[2],
                        padding: `${spacing[4]}px 0`,
                        borderRadius: radius.none,
                        borderTop: index === 0 ? "none" : `1px solid ${colors.border}`,
                        backgroundColor: "transparent",
                      }
                    : null),
                }}
              >
                <div style={{ minWidth: 0, gridArea: area("item") }}>
                  <div style={{ ...textStyle("bodyMedium"), color: colors.ink }}>{line.name}</div>
                  <div style={{ ...textStyle("dataSmall"), color: colors.inkMuted }}>
                    {line.service ? "Made to order" : (line.code ?? "")}
                  </div>
                  {line.gstRate ? (
                    <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                      {lineGstLabels([line])[0]}
                    </div>
                  ) : null}
                </div>

                <div style={cell("qty")}>
                  <QuantityStepper
                    line={line}
                    onChange={(patch) => onLineChange(line.sku, patch)}
                    onRemove={() => onRemove(line.sku)}
                  />
                </div>

                <div style={{ ...cell("price"), maxWidth: 120 }}>
                  {line.customPrice ? (
                    <Input
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="Price"
                      aria-label={`Price of ${line.name}`}
                      value={line.priceValue ?? ""}
                      aria-invalid={line.unitPrice <= 0 ? true : undefined}
                      style={{ height: 36, borderColor: colors.border }}
                      onChange={(event) => {
                        if (/^\d*\.?\d*$/.test(event.target.value)) {
                          onLineChange(line.sku, {
                            priceValue: event.target.value,
                            unitPrice: event.target.value === "" ? 0 : Number(event.target.value),
                          });
                        }
                      }}
                    />
                  ) : (
                    <span style={textStyle("data")}>{formatPrice(line.unitPrice)}</span>
                  )}
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: spacing[2],
                    gridArea: area("discount"),
                    ...(compact ? { justifySelf: "end", width: 148 } : null),
                  }}
                >
                  <Input
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={compact ? "Discount" : "0"}
                    aria-label={`Discount on ${line.name}`}
                    value={line.discountValue}
                    style={{
                      height: 36,
                      borderColor: colors.border,
                      ...(compact ? { paddingInline: spacing[3] } : null),
                    }}
                    onChange={(event) => {
                      if (/^\d*\.?\d*$/.test(event.target.value)) {
                        onLineChange(line.sku, { discountValue: event.target.value });
                      }
                    }}
                  />
                  <UnitToggle
                    type={line.discountType}
                    onChange={(discountType) => onLineChange(line.sku, { discountType })}
                  />
                </div>

                <div
                  style={{
                    textAlign: "right",
                    gridArea: area("total"),
                    alignSelf: compact ? "start" : undefined,
                  }}
                >
                  <div
                    style={{
                      ...textStyle("data"),
                      color: colors.ink,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: spacing[2],
                    }}
                  >
                    <InfoTip
                      label={`Profit on ${line.name}`}
                      mode="click"
                      align="right"
                      width={260}
                    >
                      <ProfitBreakdown
                        title="Profit on this item"
                        profit={lineProfit(line)}
                        note="After this item's discount."
                      />
                    </InfoTip>
                    {formatPrice(lineNet(line))}
                  </div>
                  {off > 0 ? (
                    <div style={{ ...textStyle("footnote"), color: colors.warning }}>
                      - {formatPrice(off)}
                    </div>
                  ) : null}
                </div>

                <div style={{ ...cell("remove"), alignSelf: "start" }}>
                  <IconButton
                    icon="close"
                    label={`Remove ${line.name}`}
                    onClick={() => onRemove(line.sku)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
