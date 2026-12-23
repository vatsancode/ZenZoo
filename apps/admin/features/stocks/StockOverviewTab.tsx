"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Badge, Card, textStyle, useScreenSize } from "@zenzoo/ui-web";
import { type ReactNode } from "react";
import { formatPrice, stockStatus } from "../../lib/stock-display";
import { formatDate, type StockItem } from "./stock-history";
import type { VariantStockSummary } from "../../lib/realStock";
import StatTile, { StatRow } from "../../components/StatTile";

interface Fact {
  label: string;
  value: ReactNode;
}

// Four equal columns (two on a phone), so facts in different rows line up with each other.
function FactGrid({ facts }: { facts: Fact[] }) {
  const { colors, spacing } = useTheme();
  const isMobile = useScreenSize() === "mobile";
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${isMobile ? 2 : 4}, minmax(0, 1fr))`,
        columnGap: isMobile ? spacing[4] : spacing[6],
        rowGap: spacing[6],
      }}
    >
      {facts.map((fact) => (
        <div key={fact.label} style={{ minWidth: 0 }}>
          <div
            style={{ ...textStyle("caption"), color: colors.inkMuted, textTransform: "uppercase" }}
          >
            {fact.label}
          </div>
          <div
            style={{
              ...textStyle("body"),
              color: colors.ink,
              marginTop: spacing[2],
              minHeight: 28,
              display: "flex",
              alignItems: "center",
            }}
          >
            {fact.value}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function StockOverviewTab({
  item,
  summary,
}: {
  item: StockItem;
  /** The figures from the server, worked out batch by batch; null while loading or if it failed. */
  summary: VariantStockSummary | null;
}) {
  const { colors, spacing } = useTheme();
  const status = stockStatus(item.quantity);
  const loading = "-";
  const valueAtCost = summary?.valueAtCost ?? 0;
  // What the stock cost on average, so the margin compares like with like.
  const averageCost = summary?.averageCost ?? summary?.latestCost ?? null;
  const margin =
    item.price > 0 && averageCost !== null
      ? Math.round(((item.price - averageCost) / item.price) * 100)
      : null;

  const itemFacts: Fact[] = [
    { label: "SKU", value: <span style={textStyle("dataSmall")}>{item.sku}</span> },
    { label: "Unit", value: item.unit },
    { label: "Status", value: <Badge tone={status.tone}>{status.label}</Badge> },
  ];
  const valueFacts: Fact[] = [
    { label: "Stock value at selling price", value: formatPrice(item.quantity * item.price) },
    {
      label: "Profit if all sold",
      value: summary ? formatPrice(item.quantity * item.price - valueAtCost) : loading,
    },
    {
      label: "Last purchased",
      value: summary?.lastPurchasedOn ? formatDate(summary.lastPurchasedOn) : "-",
    },
    { label: "Last sold", value: summary?.lastSoldOn ? formatDate(summary.lastSoldOn) : "-" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      <StatRow>
        <StatTile
          label="Available"
          value={`${item.quantity} ${item.unit}`}
          hint={<Badge tone={status.tone}>{status.label}</Badge>}
        />
        <StatTile
          label="Stock value at cost"
          value={summary ? formatPrice(valueAtCost) : loading}
          hint="Each batch at its own cost"
        />
        <StatTile
          label="Selling price"
          value={formatPrice(item.price)}
          hint={margin === null ? undefined : `Margin ${margin}%`}
        />
        <StatTile
          label="Average cost"
          value={averageCost === null ? loading : formatPrice(averageCost)}
          hint={
            summary?.latestCost != null ? `Latest ${formatPrice(summary.latestCost)}` : undefined
          }
        />
      </StatRow>

      <Card>
        <div style={{ ...textStyle("headline"), color: colors.ink, marginBottom: spacing[6] }}>
          Stock details
        </div>
        <FactGrid facts={itemFacts} />
        <hr
          style={{
            border: "none",
            borderTop: `1px solid ${colors.border}`,
            margin: `${spacing[6]}px 0`,
          }}
        />
        <FactGrid facts={valueFacts} />
      </Card>
    </div>
  );
}
