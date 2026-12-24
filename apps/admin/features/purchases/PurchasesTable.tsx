"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Badge,
  Button,
  Input,
  LoadError,
  Pagination,
  SkeletonTable,
  Table,
  textStyle,
  useScreenSize,
  type TableColumn,
} from "@zenzoo/ui-web";
import { useNavigate } from "../../lib/useNavigate";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  displayStatusLabel,
  displayStatusTone,
  listPurchasesPage,
  type Purchase,
  type PurchasesPage,
} from "./purchases";
import { PAYMENT_LABELS, PAYMENT_TONES } from "../../lib/paymentStatus";
import { formatDate, formatPrice } from "../../lib/stock-display";
import { useAccess } from "../../lib/access";

const PAGE_SIZES = [10, 25, 50];

interface ListState {
  query: string;
  page: number;
  pageSize: number;
}

/** The search and page from the address, so Back from a purchase returns to where you were. */
function readListState(params: URLSearchParams): ListState {
  const page = Number(params.get("page"));
  const size = Number(params.get("size"));
  return {
    query: params.get("q") ?? "",
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: PAGE_SIZES.includes(size) ? size : 10,
  };
}

function writeListState(state: ListState): void {
  const params = new URLSearchParams();
  if (state.query) params.set("q", state.query);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.pageSize !== 10) params.set("size", String(state.pageSize));
  const search = params.toString();
  const next = `${window.location.pathname}${search ? `?${search}` : ""}`;
  if (next !== `${window.location.pathname}${window.location.search}`)
    window.history.replaceState(window.history.state, "", next);
}

export default function PurchasesTable() {
  const { colors, spacing } = useTheme();
  const router = useNavigate();
  const screen = useScreenSize();
  const isMobile = screen === "mobile";
  const isTablet = screen === "tablet";
  const canEdit = useAccess().can("purchases", "edit");
  const searchParams = useSearchParams();
  const [initial] = useState(() => readListState(new URLSearchParams(searchParams.toString())));
  const [query, setQuery] = useState(initial.query);
  // The search sent to the server: typing waits a moment so every keystroke isn't a request.
  const [search, setSearch] = useState(initial.query.trim());
  const [page, setPage] = useState(initial.page);
  const [pageSize, setPageSize] = useState(initial.pageSize);
  // null until the first answer arrives.
  const [result, setResult] = useState<PurchasesPage | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  // Bumped by Try again, so the same page is asked for once more.
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === search) return;
    const timer = setTimeout(() => {
      setSearch(trimmed);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, search]);

  // One page at a time. Aborting the last request means a slow, older answer never overwrites a newer one.
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    listPurchasesPage({ q: search }, page, pageSize, controller.signal)
      .then((next) => {
        setResult(next);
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
  }, [search, page, pageSize, retryKey]);

  useEffect(() => {
    writeListState({ query: search, page, pageSize });
  }, [search, page, pageSize]);

  const columns: TableColumn<Purchase>[] = [
    {
      key: "reference",
      header: "Invoice",
      render: (purchase) => {
        const invoice = (
          <span style={{ ...textStyle("dataSmall"), color: colors.inkMuted }}>
            {purchase.reference ?? "-"}
          </span>
        );
        if (!isTablet) return invoice;
        // No room for a date column on a tablet, so the date sits under the invoice number.
        return (
          <div style={{ whiteSpace: "nowrap" }}>
            {invoice}
            <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
              {formatDate(purchase.date)}
            </div>
          </div>
        );
      },
    },
    {
      key: "vendor",
      header: "Vendor",
      width: "28%",
      phone: "title",
      render: (purchase) => purchase.supplierName,
    },
    {
      key: "date",
      header: "Date",
      phone: "subtitle",
      render: (purchase) => formatDate(purchase.date),
    },
    {
      key: "status",
      header: "Status",
      render: (purchase) => (
        <span style={isTablet || isMobile ? { whiteSpace: "nowrap" } : undefined}>
          <Badge tone={displayStatusTone(purchase)}>{displayStatusLabel(purchase)}</Badge>
        </span>
      ),
    },
    {
      key: "payment",
      header: "Payment",
      render: (purchase) =>
        purchase.paymentStatus ? (
          <span style={{ whiteSpace: "nowrap" }}>
            <Badge tone={PAYMENT_TONES[purchase.paymentStatus]}>
              {PAYMENT_LABELS[purchase.paymentStatus]}
            </Badge>
            {purchase.paymentStatus === "partly_paid" ? (
              <span style={{ ...textStyle("footnote"), color: colors.inkMuted, display: "block" }}>
                {formatPrice(purchase.owed)} to pay
              </span>
            ) : null}
          </span>
        ) : (
          <span style={{ color: colors.inkFaint }}>-</span>
        ),
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      phone: "aside",
      render: (purchase) => <span style={textStyle("data")}>{formatPrice(purchase.total)}</span>,
    },
  ];

  const shownColumns = isTablet ? columns.filter((column) => column.key !== "date") : columns;

  const message = (text: string) => (
    <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
      {text}
    </div>
  );

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          // On a phone the button goes under the search, each the full width.
          flexWrap: isMobile ? "wrap" : undefined,
          gap: isMobile ? spacing[3] : spacing[4],
          marginBottom: spacing[6],
        }}
      >
        <div style={isMobile ? { flex: "1 1 240px" } : { maxWidth: 360, width: "100%" }}>
          <Input
            type="search"
            placeholder="Search invoice, vendor, status..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search purchases"
          />
        </div>
        {canEdit ? (
          <Button
            variant="primary"
            loading={router.pending}
            onClick={() => router.push("/purchases/new")}
            style={isMobile ? { flex: "1 1 auto" } : undefined}
          >
            Add purchase
          </Button>
        ) : null}
      </div>

      {loadFailed && result !== null ? (
        <div style={{ marginBottom: spacing[4] }}>
          <LoadError
            message="Couldn't refresh the purchases."
            onRetry={() => setRetryKey((key) => key + 1)}
            retrying={loading}
          />
        </div>
      ) : null}
      {result === null && loadFailed ? (
        <LoadError
          message="Couldn't load the purchases."
          onRetry={() => setRetryKey((key) => key + 1)}
          retrying={loading}
        />
      ) : result === null ? (
        <SkeletonTable columns={shownColumns} rows={5} />
      ) : result.items.length === 0 ? (
        message(
          search
            ? "No purchases match your search."
            : canEdit
              ? "No purchases yet. Add your first one."
              : "No purchases yet.",
        )
      ) : (
        <>
          <Table
            columns={shownColumns}
            rows={result.items}
            getRowKey={(purchase) => purchase.id}
            onRowClick={(purchase) => router.push(`/purchases/${encodeURIComponent(purchase.id)}`)}
          />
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
