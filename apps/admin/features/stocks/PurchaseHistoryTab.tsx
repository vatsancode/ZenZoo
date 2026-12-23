"use client";

import { useEffect, useState } from "react";
import { useTheme } from "@zenzoo/design-tokens";
import {
  LoadError,
  Pagination,
  SkeletonTable,
  Table,
  textStyle,
  type TableColumn,
} from "@zenzoo/ui-web";
import { formatPrice } from "../../lib/stock-display";
import { formatDate, type StockItem } from "./stock-history";
import {
  getPurchasesSummary,
  listPurchasesPage,
  purchaseLinesForVariant,
  type PurchasesPage,
  type PurchasesSummary,
  type VariantPurchaseLine,
} from "../purchases/purchases";
import StatTile, { StatRow } from "../../components/StatTile";

const PAGE_SIZES = [10, 25, 50];

/**
 * What was bought of this variant: totals for all time, and the purchases one page at a time.
 * Only ordered and received purchases count; drafts and cancelled ones were never bought.
 */
export default function PurchaseHistoryTab({
  item,
  variantId,
}: {
  item: StockItem;
  variantId: string;
}) {
  const { colors, spacing } = useTheme();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [result, setResult] = useState<PurchasesPage | null>(null);
  const [summary, setSummary] = useState<PurchasesSummary | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  // Bumped by Try again, so the same page is asked for once more.
  const [retryKey, setRetryKey] = useState(0);

  // Another variant starts again from the first page.
  useEffect(() => {
    setPage(1);
    setResult(null);
    setSummary(null);
  }, [variantId]);

  useEffect(() => {
    if (!variantId) return;
    const controller = new AbortController();
    setLoading(true);
    Promise.all([
      listPurchasesPage({ variantId, boughtOnly: true }, page, pageSize, controller.signal),
      getPurchasesSummary({ variantId }, controller.signal),
    ])
      .then(([next, totals]) => {
        setResult(next);
        setSummary(totals);
        setLoadFailed(false);
        // The server sends the last real page when asked past the end; follow it.
        if (next.page !== page) setPage(next.page);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [variantId, page, pageSize, retryKey]);

  const lines = result ? purchaseLinesForVariant(result.items, variantId) : [];
  const quantity = summary?.quantity ?? 0;
  const spent = summary?.spent ?? 0;
  const averageCost = quantity > 0 ? Math.round(spent / quantity) : 0;

  const columns: TableColumn<VariantPurchaseLine>[] = [
    { key: "date", header: "Date", phone: "subtitle", render: (row) => formatDate(row.date) },
    {
      key: "reference",
      header: "Purchase no.",
      render: (row) => (
        <span style={{ ...textStyle("dataSmall"), color: colors.inkMuted }}>
          {row.reference ?? "-"}
        </span>
      ),
    },
    {
      key: "vendor",
      header: "Vendor",
      width: "24%",
      phone: "title",
      render: (row) => row.supplierName,
    },
    {
      key: "quantity",
      header: "Quantity",
      render: (row) => (
        <span style={textStyle("data")}>
          {row.quantity} {item.unit}
        </span>
      ),
    },
    {
      key: "unitCost",
      header: "Cost per unit",
      render: (row) => <span style={textStyle("data")}>{formatPrice(row.unitCost)}</span>,
    },
    {
      key: "total",
      header: "Total",
      phone: "aside",
      render: (row) => <span style={textStyle("data")}>{formatPrice(row.total)}</span>,
    },
  ];

  const retry = () => setRetryKey((key) => key + 1);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      <StatRow>
        <StatTile
          label="Total purchased"
          value={summary ? `${quantity} ${item.unit}` : "-"}
          hint={summary ? `${summary.purchases} purchases` : undefined}
        />
        <StatTile label="Total spent" value={summary ? formatPrice(spent) : "-"} />
        <StatTile
          label="Average cost"
          value={summary ? formatPrice(averageCost) : "-"}
          hint={`per ${item.unit}`}
        />
        <StatTile
          label="Last purchase"
          value={summary?.lastDate ? formatDate(summary.lastDate) : "-"}
          hint={summary?.lastSupplierName ?? undefined}
        />
      </StatRow>
      {loadFailed && result !== null ? (
        <LoadError message="Couldn't refresh the purchases." onRetry={retry} retrying={loading} />
      ) : null}
      {result === null && loadFailed ? (
        <LoadError message="Couldn't load the purchases." onRetry={retry} retrying={loading} />
      ) : result === null ? (
        <SkeletonTable columns={columns} rows={3} />
      ) : result.total === 0 ? (
        <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
          Nothing has been purchased for this variant yet.
        </div>
      ) : (
        <>
          <Table columns={columns} rows={lines} getRowKey={(row) => row.id} />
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
