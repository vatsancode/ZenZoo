"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Badge,
  Button,
  Input,
  Pagination,
  Table,
  textStyle,
  useScreenSize,
  type TableColumn,
} from "@zenzoo/ui-web";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useNavigate } from "../../lib/useNavigate";
import { useEffect, useMemo, useState } from "react";
import { accountLabel, paymentMethodLabel } from "../../lib/payment-options";
import {
  getSalesSummary,
  listSalesPage,
  salePaymentLabel,
  SALE_STATUS_LABEL,
  saleDiscountTotal,
  saleProfitOf,
  saleStatus,
  type Sale,
  type SalesPage,
  type SalesQuery,
  type SalesSummary,
} from "./sales";
import { formatDate, formatPrice } from "../../lib/stock-display";
import FilterPills, { type FilterGroup } from "../../components/FilterPills";
import SalesFilterSheet, { NO_FILTERS, type SalesFilters } from "./SalesFilterSheet";
import StatTile, { StatRow } from "../../components/StatTile";
import { getAttentionCount } from "../../lib/saleAttention";

function itemCount(sale: Sale): string {
  const count = sale.lines.reduce((sum, line) => sum + line.quantity, 0);
  return `${count} ${count === 1 ? "item" : "items"}`;
}

const PAGE_SIZES = [10, 25, 50];

interface ListState {
  query: string;
  filters: SalesFilters;
  page: number;
  pageSize: number;
}

/** The list's search, filters and page from the address, so Back returns to where you were. */
function readListState(params: URLSearchParams): ListState {
  const list = (key: string) => (params.get(key) ?? "").split(",").filter((part) => part !== "");
  const day = (key: string) => {
    const value = params.get(key) ?? "";
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
  };
  const page = Number(params.get("page"));
  const size = Number(params.get("size"));
  return {
    query: params.get("q") ?? "",
    filters: {
      ...NO_FILTERS,
      from: day("from"),
      to: day("to"),
      methods: list("methods"),
      accounts: list("accounts"),
      categories: params.getAll("category").filter(Boolean),
    },
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: PAGE_SIZES.includes(size) ? size : 10,
  };
}

function writeListState(state: ListState): void {
  const params = new URLSearchParams();
  if (state.query) params.set("q", state.query);
  if (state.filters.from) params.set("from", state.filters.from);
  if (state.filters.to) params.set("to", state.filters.to);
  if (state.filters.methods.length) params.set("methods", state.filters.methods.join(","));
  if (state.filters.accounts.length) params.set("accounts", state.filters.accounts.join(","));
  for (const name of state.filters.categories) params.append("category", name);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.pageSize !== 10) params.set("size", String(state.pageSize));
  const search = params.toString();
  const next = `${window.location.pathname}${search ? `?${search}` : ""}`;
  if (next !== `${window.location.pathname}${window.location.search}`)
    window.history.replaceState(window.history.state, "", next);
}

/** Every sale that has been made: totals up top, then a searchable, filterable list. */
export default function SalesTable() {
  const { colors, spacing, radius } = useTheme();
  const router = useNavigate();
  const screen = useScreenSize();
  const isMobile = screen === "mobile";
  const isDesktop = screen === "desktop";
  // The search, filters and page live in the address too, so Back from a sale lands on the same spot.
  const searchParams = useSearchParams();
  const [initial] = useState(() => readListState(new URLSearchParams(searchParams.toString())));
  const [query, setQuery] = useState(initial.query);
  const [filters, setFilters] = useState<SalesFilters>(initial.filters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(initial.page);
  const [pageSize, setPageSize] = useState(initial.pageSize);
  // The search sent to the server: typing waits a moment so every keystroke isn't a request.
  const [search, setSearch] = useState(initial.query.trim());
  const [result, setResult] = useState<SalesPage | null>(null);
  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Till sales flagged or held by the server, and stock still owed to them.
  const [attention, setAttention] = useState(0);

  useEffect(() => {
    getAttentionCount()
      .then((count) => setAttention(count.flagged + count.held + count.owed))
      .catch(() => setAttention(0));
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === search) return;
    const timer = setTimeout(() => {
      setSearch(trimmed);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, search]);

  const salesQuery = useMemo<SalesQuery>(
    () => ({
      q: search,
      from: filters.from || undefined,
      to: filters.to || undefined,
      methods: filters.methods,
      accounts: filters.accounts,
      categories: filters.categories,
      includeVoided: true,
    }),
    [search, filters],
  );

  // One page at a time. Aborting the last request means a slow, older answer never overwrites a newer one.
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    listSalesPage(salesQuery, page, pageSize, controller.signal)
      .then((next) => {
        setResult(next);
        setLoadError(null);
        // The server sends the last real page when asked past the end; follow it.
        if (next.page !== page) setPage(next.page);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(reason instanceof Error ? reason.message : "Couldn't load sales.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [salesQuery, page, pageSize]);

  // The figures cover every matching sale, so they change with the filter, not the page.
  useEffect(() => {
    const controller = new AbortController();
    getSalesSummary(salesQuery, controller.signal)
      .then(setSummary)
      .catch(() => {
        if (!controller.signal.aborted) setSummary(null);
      });
    return () => controller.abort();
  }, [salesQuery]);

  useEffect(() => {
    writeListState({ query: search, filters, page, pageSize });
  }, [search, filters, page, pageSize]);

  const revenue = summary?.revenue ?? 0;
  const refunds = summary?.refunds ?? 0;
  const discounts = summary?.discounts ?? 0;
  const profit = summary?.profit ?? 0;
  const units = summary?.units ?? 0;
  const total = result?.total ?? 0;
  const filtering =
    search !== "" ||
    filters.from !== "" ||
    filters.to !== "" ||
    filters.methods.length > 0 ||
    filters.accounts.length > 0 ||
    filters.categories.length > 0;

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
            onClear: () => {
              setFilters({ ...filters, from: "", to: "" });
              setPage(1);
            },
          },
        ]
      : []),
    ...(filters.categories.length > 0
      ? [
          {
            key: "categories",
            label: "Category",
            values: filters.categories,
            onClear: () => {
              setFilters({ ...filters, categories: [] });
              setPage(1);
            },
          },
        ]
      : []),
    ...(filters.methods.length > 0
      ? [
          {
            key: "methods",
            label: "Payment",
            values: filters.methods.map((code) => paymentMethodLabel(code)),
            onClear: () => {
              setFilters({ ...filters, methods: [] });
              setPage(1);
            },
          },
        ]
      : []),
    ...(filters.accounts.length > 0
      ? [
          {
            key: "accounts",
            label: "Received into",
            values: filters.accounts.map((id) => accountLabel(id)),
            onClear: () => {
              setFilters({ ...filters, accounts: [] });
              setPage(1);
            },
          },
        ]
      : []),
  ];
  const activeCount = groups.length;

  const visible = result?.items ?? [];

  const muted = (value: string) => (
    <span style={{ ...textStyle("dataSmall"), color: colors.inkMuted }}>{value}</span>
  );

  const columns: TableColumn<Sale>[] = [
    {
      key: "number",
      header: "Invoice",
      width: "13%",
      phone: "title",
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
          {screen === "tablet" ? (
            <span
              style={{ ...textStyle("footnote"), color: colors.inkMuted, whiteSpace: "nowrap" }}
            >
              {formatDate(sale.date)}
            </span>
          ) : null}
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
      phone: "subtitle",
      render: (sale) => {
        const name = sale.customerId ? (
          sale.customerName
        ) : (
          <span style={{ color: colors.inkMuted }}>{sale.customerName}</span>
        );
        if (screen !== "tablet") return name;
        return (
          <>
            {name}
            <span style={{ ...textStyle("footnote"), color: colors.inkMuted, display: "block" }}>
              {itemCount(sale)}
            </span>
          </>
        );
      },
    },
    {
      key: "items",
      header: "Items",
      render: itemCount,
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
          <span style={isDesktop ? undefined : { whiteSpace: "nowrap" }}>
            <Badge
              tone={status === "completed" ? "success" : status === "voided" ? "danger" : "warning"}
            >
              {SALE_STATUS_LABEL[status]}
            </Badge>
          </span>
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
      phone: "aside",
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

  const phoneLink = isMobile
    ? ({ order: 2, flex: "1 1 auto", textAlign: "center", whiteSpace: "nowrap" } as const)
    : undefined;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            // On a phone, search and Filters share the first line and the links take the next.
            flexWrap: isMobile ? "wrap" : undefined,
            gap: spacing[3],
          }}
        >
          <div style={isMobile ? { flex: "1 1 200px" } : { maxWidth: 360, width: "100%" }}>
            <Input
              type="search"
              placeholder="Search invoice, customer, item..."
              aria-label="Search sales"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
            />
          </div>
          <div
            style={{
              display: isMobile ? "contents" : "flex",
              alignItems: "center",
              gap: spacing[3],
              ...(isDesktop ? null : { flexShrink: 0, whiteSpace: "nowrap" }),
            }}
          >
            {attention > 0 ? (
              <Link
                href="/sales/attention"
                style={{
                  ...textStyle("callout"),
                  fontWeight: 700,
                  color: colors.warning,
                  ...phoneLink,
                  padding: `${spacing[2]}px ${spacing[3]}px`,
                  border: `1px solid ${colors.border}`,
                  borderRadius: radius.full,
                  textDecoration: "none",
                }}
              >
                Needs attention · {attention}
              </Link>
            ) : null}
            {/* The GST report link is hidden for now; the page still works at /sales/gst. */}
            <Button
              type="button"
              variant="secondary"
              onClick={() => setFiltersOpen(true)}
              style={{
                backgroundColor: "transparent",
                border: `1px solid ${colors.border}`,
                ...(isMobile ? { order: 1 } : null),
              }}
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
          value={summary ? String(summary.count) : "-"}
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

      {result === null ? (
        <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
          {loadError ?? "Loading sales..."}
        </div>
      ) : total === 0 ? (
        <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
          {loadError ??
            (filtering
              ? "No sales match your search or filters."
              : "No sales yet. Sales made at the Point of Sale appear here.")}
        </div>
      ) : (
        <div style={{ opacity: loading ? 0.6 : 1, transition: "opacity 120ms" }}>
          {loadError && (
            <div
              style={{ ...textStyle("callout"), color: colors.danger, paddingBottom: spacing[3] }}
            >
              {loadError}
            </div>
          )}
          <Table
            // On a tablet the date sits under the invoice number and the items under the customer,
            // so every column fits.
            columns={
              screen === "tablet"
                ? columns.filter((column) => column.key !== "date" && column.key !== "items")
                : columns
            }
            rows={visible}
            getRowKey={(sale) => sale.id}
            onRowClick={(sale) => router.push(`/sales/${encodeURIComponent(sale.id)}`)}
          />
          <Pagination
            page={result.page}
            pageSize={pageSize}
            total={total}
            onPageChange={setPage}
            pageSizeOptions={PAGE_SIZES}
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
