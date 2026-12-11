"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Badge,
  Button,
  Input,
  Pagination,
  Table,
  textStyle,
  type TableColumn,
} from "@zenzoo/ui-web";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { accountLabel, paymentMethodLabel } from "../../lib/payment-options";
import {
  listSales,
  saleMethods,
  salePaymentLabel,
  SALE_STATUS_LABEL,
  saleDiscountTotal,
  saleProfitOf,
  saleRefundTotal,
  saleStatus,
  type Sale,
} from "./sales";
import { formatDate, formatPrice } from "../../lib/stock-display";
import FilterPills, { type FilterGroup } from "../../components/FilterPills";
import SalesFilterSheet, { NO_FILTERS, type SalesFilters } from "./SalesFilterSheet";
import StatTile, { StatRow } from "../../components/StatTile";
import { getAttentionCount } from "../../lib/saleAttention";

/** Every sale that has been made: totals up top, then a searchable, filterable list. */
export default function SalesTable() {
  const { colors, spacing, radius } = useTheme();
  const router = useRouter();
  const [sales, setSales] = useState<Sale[] | null>(null);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<SalesFilters>(NO_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Till sales flagged or held by the server, and stock still owed to them.
  const [attention, setAttention] = useState(0);

  useEffect(() => {
    getAttentionCount()
      .then((count) => setAttention(count.flagged + count.held + count.owed))
      .catch(() => setAttention(0));
  }, []);

  useEffect(() => {
    listSales({ includeVoided: true })
      .then(setSales)
      .catch((reason: unknown) => {
        setSales([]);
        setLoadError(reason instanceof Error ? reason.message : "Couldn't load sales.");
      });
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (sales ?? []).filter((sale) => {
      // A sale that spent any store credit counts under "Store credit", even if money paid the rest.
      if (filters.methods.length > 0 && !saleMethods(sale).some((m) => filters.methods.includes(m)))
        return false;
      if (
        filters.accounts.length > 0 &&
        !sale.payments.some((payment) => filters.accounts.includes(payment.accountId))
      )
        return false;
      if (filters.from !== "" && sale.date < filters.from) return false;
      if (filters.to !== "" && sale.date > filters.to) return false;
      if (!q) return true;
      return (
        sale.number.toLowerCase().includes(q) ||
        sale.customerName.toLowerCase().includes(q) ||
        sale.lines.some(
          (line) =>
            line.name.toLowerCase().includes(q) || (line.code ?? "").toLowerCase().includes(q),
        )
      );
    });
  }, [sales, query, filters]);

  // The figures follow the filter, so "UPI only" shows what UPI brought in.
  // A cancelled sale never happened, so it is listed but counts for nothing.
  const counted = filtered.filter((sale) => !sale.voided);
  const revenue = counted.reduce((sum, sale) => sum + sale.total - saleRefundTotal(sale), 0);
  const refunds = counted.reduce((sum, sale) => sum + saleRefundTotal(sale), 0);
  const discounts = counted.reduce((sum, sale) => sum + saleDiscountTotal(sale), 0);
  const profit = counted.reduce((sum, sale) => sum + saleProfitOf(sale).profit, 0);
  const units = counted.reduce(
    (sum, sale) => sum + sale.lines.reduce((inner, line) => inner + line.quantity, 0),
    0,
  );

  const rangeLabel =
    filters.from && filters.to
      ? filters.from === filters.to
        ? formatDate(filters.from)
        : `${formatDate(filters.from)} - ${formatDate(filters.to)}`
      : filters.from
        ? `From ${formatDate(filters.from)}`
        : filters.to
          ? `Until ${formatDate(filters.to)}`
          : "";
  // One removable pill per active choice: the date range, each method, each account.
  // One pill per filter, however many values it holds.
  const groups: FilterGroup[] = [
    ...(rangeLabel
      ? [
          {
            key: "range",
            label: "Date",
            values: [rangeLabel],
            onClear: () => setFilters({ ...filters, from: "", to: "" }),
          },
        ]
      : []),
    ...(filters.methods.length > 0
      ? [
          {
            key: "methods",
            label: "Payment",
            values: filters.methods.map((code) => paymentMethodLabel(code)),
            onClear: () => setFilters({ ...filters, methods: [] }),
          },
        ]
      : []),
    ...(filters.accounts.length > 0
      ? [
          {
            key: "accounts",
            label: "Received into",
            values: filters.accounts.map((id) => accountLabel(id)),
            onClear: () => setFilters({ ...filters, accounts: [] }),
          },
        ]
      : []),
  ];
  const activeCount = groups.length;

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const muted = (value: string) => (
    <span style={{ ...textStyle("dataSmall"), color: colors.inkMuted }}>{value}</span>
  );

  const columns: TableColumn<Sale>[] = [
    {
      key: "number",
      header: "Invoice",
      width: "13%",
      render: (sale) => (
        <div style={{ display: "flex", flexDirection: "column", gap: spacing[1] }}>
          <span style={{ display: "flex", alignItems: "center", gap: spacing[2] }}>
            {muted(sale.number)}
            {sale.openFlags ? (
              <span
                title="Needs attention"
                aria-label="Needs attention"
                style={{ color: colors.warning, fontWeight: 700 }}
              >
                !
              </span>
            ) : null}
          </span>
          {sale.fromTill ? (
            <span style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
              Till{sale.tillName ? ` · ${sale.tillName}` : ""}
            </span>
          ) : null}
        </div>
      ),
    },
    { key: "date", header: "Date", render: (sale) => formatDate(sale.date) },
    {
      key: "customer",
      header: "Customer",
      width: "20%",
      render: (sale) =>
        sale.customerId ? (
          sale.customerName
        ) : (
          <span style={{ color: colors.inkMuted }}>{sale.customerName}</span>
        ),
    },
    {
      key: "items",
      header: "Items",
      render: (sale) => {
        const count = sale.lines.reduce((sum, line) => sum + line.quantity, 0);
        return `${count} ${count === 1 ? "item" : "items"}`;
      },
    },
    {
      key: "payment",
      header: "Payment",
      render: (sale) => (
        <span>
          {salePaymentLabel(sale)}
          <span style={{ ...textStyle("footnote"), color: colors.inkMuted, display: "block" }}>
            {sale.payments.length === 0
              ? "No money taken"
              : Array.from(
                  new Set(sale.payments.map((payment) => accountLabel(payment.accountId))),
                ).join(", ")}
            {sale.creditUsed ? ` · ${formatPrice(sale.creditUsed)} credit` : ""}
            {sale.dueAmount ? ` · ${formatPrice(sale.dueAmount)} due` : ""}
          </span>
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (sale) => {
        const status = saleStatus(sale);
        return (
          <Badge
            tone={status === "completed" ? "success" : status === "voided" ? "danger" : "warning"}
          >
            {SALE_STATUS_LABEL[status]}
          </Badge>
        );
      },
    },
    {
      key: "discount",
      header: "Discount",
      align: "right",
      render: (sale) => {
        const off = saleDiscountTotal(sale);
        return off > 0 ? (
          <span style={{ ...textStyle("data"), color: colors.warning }}>- {formatPrice(off)}</span>
        ) : (
          muted("-")
        );
      },
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: (sale) => <span style={textStyle("data")}>{formatPrice(sale.total)}</span>,
    },
    {
      key: "profit",
      header: "Profit",
      align: "right",
      render: (sale) => {
        const result = saleProfitOf(sale);
        return result.known ? (
          <span
            style={{
              ...textStyle("data"),
              color: result.profit < 0 ? colors.danger : colors.success,
            }}
          >
            {formatPrice(result.profit)}
          </span>
        ) : (
          muted("-")
        );
      },
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: spacing[3],
          }}
        >
          <div style={{ maxWidth: 360, width: "100%" }}>
            <Input
              type="search"
              placeholder="Search invoice, customer, item..."
              aria-label="Search sales"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: spacing[3] }}>
            {attention > 0 ? (
              <Link
                href="/sales/attention"
                style={{
                  ...textStyle("callout"),
                  fontWeight: 700,
                  color: colors.warning,
                  padding: `${spacing[2]}px ${spacing[3]}px`,
                  border: `1px solid ${colors.border}`,
                  borderRadius: radius.full,
                  textDecoration: "none",
                }}
              >
                Needs attention · {attention}
              </Link>
            ) : null}
            <Link
              href="/sales/gst"
              style={{
                ...textStyle("callout"),
                fontWeight: 600,
                color: colors.ink,
                padding: `${spacing[2]}px ${spacing[3]}px`,
                border: `1px solid ${colors.border}`,
                borderRadius: radius.full,
                textDecoration: "none",
              }}
            >
              GST report
            </Link>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setFiltersOpen(true)}
              style={{ backgroundColor: "transparent", border: `1px solid ${colors.border}` }}
            >
              Filters{activeCount > 0 ? ` · ${activeCount}` : ""}
            </Button>
          </div>
        </div>

        <FilterPills
          groups={groups}
          onEdit={() => setFiltersOpen(true)}
          onClearAll={() => {
            setFilters(NO_FILTERS);
            setPage(1);
          }}
        />
      </div>

      <StatRow>
        <StatTile
          label="Sales"
          value={String(filtered.length)}
          hint={`${units} ${units === 1 ? "unit" : "units"} sold`}
        />
        <StatTile
          label="Revenue"
          value={formatPrice(revenue)}
          hint={refunds > 0 ? `After ${formatPrice(refunds)} refunded` : "Taken after discounts"}
        />
        <StatTile
          label="Discounts given"
          value={formatPrice(discounts)}
          hint="On items and bills"
        />
        <StatTile label="Profit" value={formatPrice(profit)} hint="Revenue less cost of goods" />
      </StatRow>

      {sales === null ? (
        <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
          Loading sales...
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
          {loadError ??
            (sales.length === 0
              ? "No sales yet. Sales made at the Point of Sale appear here."
              : "No sales match your search.")}
        </div>
      ) : (
        <div>
          <Table
            columns={columns}
            rows={visible}
            getRowKey={(sale) => sale.id}
            onRowClick={(sale) => router.push(`/sales/${encodeURIComponent(sale.id)}`)}
          />
          <Pagination
            page={currentPage}
            pageSize={pageSize}
            total={filtered.length}
            onPageChange={setPage}
            pageSizeOptions={[10, 25, 50]}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </div>
      )}
      <SalesFilterSheet
        open={filtersOpen}
        filters={filters}
        onClose={() => setFiltersOpen(false)}
        onApply={(next) => {
          setFilters(next);
          setPage(1);
          setFiltersOpen(false);
        }}
      />
    </div>
  );
}
