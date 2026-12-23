"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Icon,
  Notice,
  Pagination,
  Select,
  Table,
  textStyle,
  useScreenSize,
  type TableColumn,
} from "@zenzoo/ui-web";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { datePresets, isoDate } from "../../lib/date-ranges";
import { formatDate, formatPrice } from "../../lib/stock-display";
import { listAccounts, type Account } from "../settings/accounts";
import {
  LEDGER_KIND_LABELS,
  listLedger,
  type LedgerKind,
  type LedgerPage,
  type LedgerRow,
} from "./ledger";

const ALL = "";

/** "in" / "out", or one kind of movement - one picker for both. */
const TYPE_OPTIONS = [
  { value: ALL, label: "All money" },
  { value: "in", label: "Money in" },
  { value: "out", label: "Money out" },
  ...(Object.entries(LEDGER_KIND_LABELS) as [LedgerKind, string][]).map(([kind, label]) => ({
    value: kind,
    label,
  })),
];

const LINK_PATHS = { sale: "/sales", purchase: "/purchases", customer: "/customers" } as const;

const PAGE_SIZES = [25, 50, 100];

interface ListState {
  accountId: string;
  type: string;
  period: string;
  page: number;
  pageSize: number;
}

/** The filters and page from the address. Anything unknown falls back to the default. */
function readListState(params: URLSearchParams): ListState {
  const type = params.get("type") ?? ALL;
  const period = params.get("period") ?? "all";
  const page = Number(params.get("page"));
  const size = Number(params.get("size"));
  return {
    accountId: params.get("account") ?? ALL,
    type: TYPE_OPTIONS.some((option) => option.value === type) ? type : ALL,
    period: datePresets().some((preset) => preset.id === period) ? period : "all",
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: PAGE_SIZES.includes(size) ? size : 25,
  };
}

function writeListState(state: ListState): void {
  const params = new URLSearchParams();
  if (state.accountId) params.set("account", state.accountId);
  if (state.type) params.set("type", state.type);
  if (state.period !== "all") params.set("period", state.period);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.pageSize !== 25) params.set("size", String(state.pageSize));
  const search = params.toString();
  const next = `${window.location.pathname}${search ? `?${search}` : ""}`;
  if (next !== `${window.location.pathname}${window.location.search}`)
    window.history.replaceState(window.history.state, "", next);
}

/**
 * Every money in and out of the store's accounts, newest first. Read-only on purpose: a ledger
 * row is never changed or removed - a correction shows up as a row of its own.
 */
export default function TransactionsTable() {
  const { colors, spacing } = useTheme();
  const screen = useScreenSize();
  const isDesktop = screen === "desktop";
  const isTablet = screen === "tablet";
  const isMobile = screen === "mobile";
  const [accounts, setAccounts] = useState<Account[]>([]);
  // The filters and page live in the address too, so Back from a sale or purchase lands on the same spot.
  const searchParams = useSearchParams();
  const [initial] = useState(() => readListState(new URLSearchParams(searchParams.toString())));
  const [accountId, setAccountId] = useState(initial.accountId);
  const [type, setType] = useState(initial.type);
  const [period, setPeriod] = useState(initial.period);
  const [page, setPage] = useState(initial.page);
  const [pageSize, setPageSize] = useState(initial.pageSize);
  const [data, setData] = useState<LedgerPage | null>(null);
  // Whether `data` was asked for with no choices made, so an empty list means there is nothing at all.
  const [dataIsAll, setDataIsAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only the newest request may fill the table.
  const latest = useRef(0);

  const presets = datePresets();
  const range = presets.find((preset) => preset.id === period) ?? presets[presets.length - 1]!;

  useEffect(() => {
    listAccounts()
      .then(setAccounts)
      .catch(() => setAccounts([]));
  }, []);

  useEffect(() => {
    const request = ++latest.current;
    setError(null);
    listLedger({
      accountId: accountId || undefined,
      direction: type === "in" || type === "out" ? type : undefined,
      kind: type !== ALL && type !== "in" && type !== "out" ? (type as LedgerKind) : undefined,
      from: range.from,
      to: range.to,
      page,
      pageSize,
    })
      .then((result) => {
        if (request !== latest.current) return;
        setData(result);
        // The server sends the last real page when asked past the end; follow it.
        if (result.page !== page) setPage(result.page);
        setDataIsAll(accountId === ALL && type === ALL && period === "all");
      })
      .catch((reason: unknown) => {
        if (request !== latest.current) return;
        setData(null);
        setError(reason instanceof Error ? reason.message : "Couldn't load the transactions.");
      });
    // range comes from period, which is in the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, type, period, page, pageSize]);

  useEffect(() => {
    writeListState({ accountId, type, period, page, pageSize });
  }, [accountId, type, period, page, pageSize]);

  const accountOptions = [
    { value: ALL, label: "All accounts" },
    ...accounts.map((account) => ({ value: account.id, label: account.name })),
  ];

  const columns: TableColumn<LedgerRow>[] = [
    {
      key: "when",
      header: "When",
      width: "150px",
      phone: "subtitle",
      render: (row) => {
        const at = new Date(row.at);
        const time = at.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
        if (isMobile) return `${formatDate(isoDate(at))}, ${time}`;
        return (
          <div style={isTablet ? { whiteSpace: "nowrap" } : undefined}>
            <div>{formatDate(isoDate(at))}</div>
            <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>{time}</div>
          </div>
        );
      },
    },
    {
      key: "account",
      header: "Account",
      width: "18%",
      render: (row) => <span style={{ overflowWrap: "anywhere" }}>{row.accountName}</span>,
    },
    {
      key: "details",
      header: "Details",
      phone: "title",
      render: (row) => (
        <div style={{ minWidth: 0 }}>
          <div style={{ overflowWrap: "anywhere" }}>
            {row.link ? (
              <Link
                href={`${LINK_PATHS[row.link.type]}/${encodeURIComponent(row.link.id)}`}
                style={{ color: colors.accent, textDecoration: "none" }}
              >
                {row.description}
              </Link>
            ) : (
              row.description
            )}
          </div>
          <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
            {LEDGER_KIND_LABELS[row.kind] ?? LEDGER_KIND_LABELS.other}
            {row.by ? ` · ${row.by}` : ""}
          </div>
          {/* No room for an account column on a tablet, so it sits with the details. */}
          {isTablet ? (
            <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
              {row.accountName}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      width: "140px",
      phone: "aside",
      render: (row) => (
        <span
          style={{
            ...textStyle("data"),
            color: row.amount > 0 ? colors.success : colors.warning,
            whiteSpace: isDesktop ? undefined : "nowrap",
          }}
        >
          {row.amount > 0 ? "+" : "-"} {formatPrice(Math.abs(row.amount))}
        </span>
      ),
    },
    {
      key: "balance",
      header: "Balance after",
      align: "right",
      width: "150px",
      render: (row) =>
        row.shared ? (
          // Every store's money moves a shared account, so this store's rows alone can't add up.
          <span
            title="Shared by every store - its balance includes other stores' money"
            aria-label="Balance hidden: shared account"
            style={{ display: "inline-flex", color: colors.inkMuted }}
          >
            <Icon name="lock" size={16} />
          </span>
        ) : (
          <span
            style={{
              ...textStyle("data"),
              color: row.balanceAfter < 0 ? colors.danger : undefined,
            }}
          >
            {formatPrice(row.balanceAfter)}
          </span>
        ),
    },
  ];

  // On a phone the account takes a line and the other two share the next; a tablet fits all three.
  const filterWidth = (width: number, ownLine = false) =>
    isDesktop ? { width } : { flex: isMobile && ownLine ? "1 1 100%" : "1 1 0", minWidth: 0 };

  const resetPage =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(1);
    };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      <div style={{ ...textStyle("body"), color: colors.inkMuted }}>
        Every money in and out of your accounts. A row is never changed or removed; a correction is
        a row of its own.
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[3],
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: isTablet ? undefined : "wrap",
            alignItems: "center",
            gap: spacing[3],
            width: isDesktop ? undefined : "100%",
          }}
        >
          <div style={filterWidth(220, true)}>
            <Select
              aria-label="Account"
              options={accountOptions}
              value={accountId}
              searchable={false}
              onChange={resetPage(setAccountId)}
            />
          </div>
          <div style={filterWidth(220)}>
            <Select
              aria-label="Type of transaction"
              options={TYPE_OPTIONS}
              value={type}
              searchable={false}
              onChange={resetPage(setType)}
            />
          </div>
          <div style={filterWidth(180)}>
            <Select
              aria-label="Period"
              options={presets.map((preset) => ({ value: preset.id, label: preset.label }))}
              value={period}
              searchable={false}
              onChange={resetPage(setPeriod)}
            />
          </div>
        </div>
      </div>

      {error ? <Notice>{error}</Notice> : null}

      {data ? (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: isMobile ? `${spacing[3]}px ${spacing[5]}px` : spacing[8],
          }}
        >
          <div>
            <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>Money in</div>
            <div style={{ ...textStyle("title3"), color: colors.success }}>
              {formatPrice(data.moneyIn)}
            </div>
          </div>
          <div>
            <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>Money out</div>
            <div style={{ ...textStyle("title3"), color: colors.warning }}>
              {formatPrice(data.moneyOut)}
            </div>
          </div>
          <div>
            <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>Transactions</div>
            <div style={{ ...textStyle("title3"), color: colors.ink }}>{data.total}</div>
          </div>
        </div>
      ) : null}

      {data && data.rows.length === 0 ? (
        <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>
          {dataIsAll ? "No transactions yet." : "No transactions match these filters."}
        </div>
      ) : null}

      {data && data.rows.length > 0 ? (
        <>
          <Table
            columns={isTablet ? columns.filter((column) => column.key !== "account") : columns}
            rows={data.rows}
            getRowKey={(row) => row.id}
          />
          <Pagination
            page={page}
            pageSize={pageSize}
            total={data.total}
            onPageChange={setPage}
            pageSizeOptions={PAGE_SIZES}
            onPageSizeChange={resetPage(setPageSize)}
          />
        </>
      ) : null}

      <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
        The list starts from the day it was switched on, with each account&apos;s balance on that
        day. Earlier money is still in Sales, Purchases, Expenses and Transfer.
      </div>
    </div>
  );
}
