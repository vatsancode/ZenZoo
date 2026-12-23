"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Badge,
  Chips,
  LoadError,
  Pagination,
  Table,
  textStyle,
  type BadgeTone,
  type TableColumn,
} from "@zenzoo/ui-web";
import { useEffect, useState } from "react";
import { formatPrice, localDay } from "../../lib/stock-display";
import {
  listStockMovementsPage,
  type MovementKind,
  type MovementRow,
  type StockMovementsPage,
} from "../../lib/realStock";
import { formatDate, type MovementType } from "./stock-history";
import StatTile, { StatRow } from "../../components/StatTile";

const TONES: Record<MovementType, BadgeTone> = {
  Sale: "neutral",
  Return: "success",
  "Used/out": "warning",
  Added: "success",
  Purchased: "success",
  "Opening stock": "success",
};

const FILTERS = [
  { value: "all", label: "All" },
  { value: "sold", label: "Sales" },
  { value: "returned", label: "Returns" },
  { value: "purchased", label: "Purchases" },
  { value: "opening", label: "Opening stock" },
  { value: "removed", label: "Used/out" },
  { value: "added", label: "Added" },
];

const LABELS: Record<MovementKind, MovementType> = {
  sold: "Sale",
  returned: "Return",
  purchased: "Purchased",
  opening: "Opening stock",
  removed: "Used/out",
  added: "Added",
};

const PAGE_SIZES = [25, 50, 100];

/** Exact decimal text from the server, signed: "+3 pcs", "−2.5 kg". */
function signed(quantity: string, unit: string): string {
  const negative = quantity.startsWith("-");
  return `${negative ? "−" : "+"}${negative ? quantity.slice(1) : quantity} ${unit}`;
}

/**
 * The real stock_movements ledger for this variant, a page at a time from the server, with totals
 * over its whole history worked out there (exact, so no 2.9999999). Append-only - nothing here can be
 * edited or undone. docs/stock-chunks.md, chunk 8.
 */
export default function StockMovementsTab({
  variantId,
  unit,
  reloadSignal,
}: {
  variantId: string;
  unit: string;
  /** Changes after stock is recorded, so the list and totals are asked for again. */
  reloadSignal?: unknown;
}) {
  const { colors, spacing } = useTheme();
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [result, setResult] = useState<StockMovementsPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!variantId) return;
    const controller = new AbortController();
    setLoading(true);
    listStockMovementsPage(
      variantId,
      filter === "all" ? null : (filter as MovementKind),
      page,
      pageSize,
      controller.signal,
    )
      .then((next) => {
        setResult(next);
        setFailed(false);
        if (next.page !== page) setPage(next.page);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [variantId, filter, page, pageSize, retryKey, reloadSignal]);

  const totals = result?.totals;
  const show = (value: string | undefined) => (value === undefined ? "..." : `${value} ${unit}`);

  const columns: TableColumn<MovementRow>[] = [
    {
      key: "date",
      header: "Date",
      phone: "subtitle",
      render: (row) => formatDate(localDay(row.occurredAt)),
    },
    {
      key: "type",
      header: "Type",
      width: "20%",
      phone: "title",
      render: (row) => (
        <Badge tone={TONES[LABELS[row.kind]]} style={{ whiteSpace: "nowrap" }}>
          {LABELS[row.kind]}
        </Badge>
      ),
    },
    {
      key: "reference",
      header: "Reference",
      width: "28%",
      render: (row) => (
        <span style={{ ...textStyle("dataSmall"), color: colors.inkMuted }}>
          {row.reason ?? row.referenceType ?? "-"}
        </span>
      ),
    },
    {
      key: "quantity",
      header: "Quantity",
      phone: "aside",
      render: (row) => <span style={textStyle("data")}>{signed(row.quantity, unit)}</span>,
    },
    {
      key: "costValue",
      header: "Cost value",
      render: (row) => (
        <span style={textStyle("data")}>
          {row.costValue.startsWith("-") ? "−" : ""}
          {formatPrice(Math.abs(Number(row.costValue)))}
        </span>
      ),
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      <StatRow>
        <StatTile
          label="Purchased"
          value={show(totals?.purchased)}
          hint="From received deliveries"
        />
        <StatTile
          label="Opening stock"
          value={show(totals?.opening)}
          hint="Starting balance, not a purchase"
        />
        <StatTile label="Sold" value={show(totals?.sold)} hint="Sales minus returns" />
        <StatTile
          label="Used/out"
          value={show(totals?.removed)}
          hint={`${show(totals?.added)} added by hand`}
        />
      </StatRow>

      <Chips
        aria-label="Show movements"
        options={FILTERS}
        value={filter}
        onChange={(next) => {
          setFilter(next);
          setPage(1);
        }}
      />

      {failed && result !== null ? (
        <LoadError
          message="Couldn't refresh the stock movements."
          onRetry={() => setRetryKey((key) => key + 1)}
          retrying={loading}
        />
      ) : null}

      {result === null && failed ? (
        <LoadError
          message="Couldn't load the stock movements."
          onRetry={() => setRetryKey((key) => key + 1)}
          retrying={loading}
        />
      ) : result === null ? (
        <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
          Loading stock movements...
        </div>
      ) : result.items.length === 0 ? (
        <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
          {filter === "all" ? "No stock movements yet." : "No movements of this type yet."}
        </div>
      ) : (
        <>
          <Table columns={columns} rows={result.items} getRowKey={(row) => row.id} />
          <Pagination
            page={result.page}
            pageSize={pageSize}
            total={result.total}
            onPageChange={setPage}
            pageSizeOptions={PAGE_SIZES}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </>
      )}
    </div>
  );
}
