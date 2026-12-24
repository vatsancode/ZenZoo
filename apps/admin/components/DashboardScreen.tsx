"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Badge, Card, LoadError, textStyle, useScreenSize } from "@zenzoo/ui-web";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAccess } from "../lib/access";
import {
  changePercent,
  describeRange,
  MAX_RANGE_DAYS,
  rangeDays,
  rangeFor,
  shortDate,
  type DateRange,
} from "../lib/dashboard";
import { getDashboard, type Dashboard } from "../lib/dashboardApi";
import { formatPrice } from "../lib/stock-display";
import BarList from "./BarList";
import CategoryBreakdownCard from "./CategoryBreakdownCard";
import DateRangePicker from "./DateRangePicker";
import OverviewEmpty, { OverviewSkeleton } from "./OverviewEmpty";
import TrendChart from "./TrendChart";

function CardHeader({
  title,
  hint,
  href,
  linkText,
}: {
  title: string;
  hint?: string;
  href?: string;
  linkText?: string;
}) {
  const { colors, spacing } = useTheme();
  const { canOpen } = useAccess();
  return (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        justifyContent: "space-between",
        gap: spacing[4],
        marginBottom: spacing[5],
      }}
    >
      <div>
        <div style={{ ...textStyle("headline"), color: colors.ink }}>{title}</div>
        {hint ? (
          <div style={{ ...textStyle("footnote"), color: colors.inkMuted, marginTop: spacing[1] }}>
            {hint}
          </div>
        ) : null}
      </div>
      {href && canOpen(href) ? (
        <Link
          href={href}
          style={{
            ...textStyle("bodyMedium"),
            color: colors.accent,
            textDecoration: "none",
            whiteSpace: "nowrap",
          }}
        >
          {linkText ?? "View all"}
        </Link>
      ) : null}
    </div>
  );
}

/** A line key for the chart: a short stroke and what it stands for. */
function Key({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  const { colors } = useTheme();
  return (
    <span
      style={{
        ...textStyle("footnote"),
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        color: colors.inkMuted,
      }}
    >
      <svg width="22" height="4" aria-hidden="true">
        <line
          x1="0"
          x2="22"
          y1="2"
          y2="2"
          stroke={color}
          strokeWidth="2"
          strokeDasharray={dashed ? "5 4" : undefined}
          strokeLinecap="round"
        />
      </svg>
      {label}
    </span>
  );
}

/**
 * The left card of the Revenue view: the total, how it moved against the period before as one
 * clear badge, and the two periods drawn as bars so the difference can be seen at a glance.
 */
function PeriodSummary({
  label,
  accent,
  upIsGood,
  current,
  previous,
  days,
  previousRange,
  periodLabel,
  detail,
}: {
  /** "Total revenue" or "Total expenses". */
  label: string;
  /** The segment's colour, used for this period's bar. */
  accent: string;
  /** Whether more is good news: revenue yes, spending no. */
  upIsGood: boolean;
  current: number;
  previous: number;
  days: number;
  previousRange?: DateRange;
  periodLabel: string;
  /** What the total is made of, in a line under it. */
  detail?: string;
}) {
  const { colors, radius, spacing } = useTheme();
  const difference = Math.round((current - previous) * 100) / 100;
  const change = changePercent(current, previous);
  const good = difference > 0 === upIsGood;
  const tone = difference === 0 ? "neutral" : good ? "success" : "danger";
  const toneColor = difference === 0 ? colors.inkMuted : good ? colors.success : colors.danger;
  const dates = !previousRange
    ? ""
    : previousRange.from === previousRange.to
      ? shortDate(previousRange.from)
      : `${shortDate(previousRange.from)} - ${shortDate(previousRange.to)}`;
  const max = Math.max(current, previous, 1);

  const bar = (label: string, hint: string, value: number, fill: string) => (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: spacing[3] }}>
        <span style={{ ...textStyle("callout"), color: colors.ink }}>
          {label}
          <span style={{ ...textStyle("footnote"), color: colors.inkMuted }}> · {hint}</span>
        </span>
        <span style={{ ...textStyle("data"), color: colors.ink, flex: "none" }}>
          {formatPrice(value)}
        </span>
      </div>
      <div
        aria-hidden="true"
        style={{
          height: 8,
          marginTop: spacing[2],
          borderRadius: radius.sm,
          backgroundColor: colors.surfaceSunken,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${Math.max((value / max) * 100, value > 0 ? 1 : 0)}%`,
            height: "100%",
            backgroundColor: fill,
            borderTopRightRadius: radius.sm,
            borderBottomRightRadius: radius.sm,
          }}
        />
      </div>
    </div>
  );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: spacing[6],
        flex: 1,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: spacing[3] }}>
        <div
          style={{ ...textStyle("caption"), color: colors.inkMuted, textTransform: "uppercase" }}
        >
          {label}
        </div>
        <div style={{ ...textStyle("display"), color: colors.ink }}>{formatPrice(current)}</div>
        {detail ? (
          <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>{detail}</div>
        ) : null}
        <div style={{ display: "flex", alignItems: "center", gap: spacing[3], flexWrap: "wrap" }}>
          <Badge tone={tone}>
            {difference === 0
              ? "No change"
              : change === null
                ? "Nothing before"
                : `${difference > 0 ? "▲" : "▼"} ${Math.abs(change)}%`}
          </Badge>
          <span style={{ ...textStyle("callout"), color: toneColor }}>
            {difference === 0
              ? "Same as before"
              : `${formatPrice(Math.abs(difference))} ${difference > 0 ? "more" : "less"}`}
          </span>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: spacing[5],
          paddingTop: spacing[5],
          borderTop: `1px solid ${colors.border}`,
        }}
      >
        {bar("This period", periodLabel.toLowerCase(), current, accent)}
        {bar(days === 1 ? "Day before" : `Previous ${days} days`, dates, previous, colors.inkFaint)}
      </div>
    </div>
  );
}

// What the server calls stock purchases among the spending categories (PURCHASES_LABEL).
const PURCHASES_LABEL = "Stock purchases";

type Segment = "revenue" | "expenses";

/** The tab and dates from the address, so Back from a list returns to what you were looking at. */
function readPlace(params: { get(key: string): string | null }): {
  range: DateRange;
  segment: Segment;
} {
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const isDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day));
  const valid = isDay(from) && isDay(to) && from <= to && rangeDays({ from, to }) <= MAX_RANGE_DAYS;
  return {
    range: valid ? { from, to } : rangeFor("7d"),
    segment: params.get("tab") === "expenses" ? "expenses" : "revenue",
  };
}

function writePlace(range: DateRange, segment: Segment): void {
  const params = new URLSearchParams();
  if (segment === "expenses") params.set("tab", segment);
  const usual = rangeFor("7d");
  if (range.from !== usual.from || range.to !== usual.to) {
    params.set("from", range.from);
    params.set("to", range.to);
  }
  const search = params.toString();
  const next = `${window.location.pathname}${search ? `?${search}` : ""}`;
  if (next !== `${window.location.pathname}${window.location.search}`)
    window.history.replaceState(window.history.state, "", next);
}

/** Where the business stands: the figures that matter, how sales are moving, and what needs attention. */
export default function DashboardScreen() {
  const { colors, name: themeName, radius, spacing } = useTheme();
  const { canOpen } = useAccess();
  const screen = useScreenSize();
  const phoneCard = screen === "mobile" ? { padding: spacing[4] } : undefined;
  const searchParams = useSearchParams();
  const [initial] = useState(() => readPlace(searchParams));
  const [range, setRange] = useState<DateRange>(initial.range);
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [segment, setSegment] = useState<Segment>(initial.segment);

  useEffect(() => {
    writePlace(range, segment);
  }, [range, segment]);

  // Everything comes from one read, worked out by the server - see getDashboard.
  useEffect(() => {
    let current = true;
    setError(null);
    getDashboard(range)
      .then((next) => {
        if (current) setData(next);
      })
      .catch((reason: unknown) => {
        if (current)
          setError(reason instanceof Error ? reason.message : "Couldn't load the dashboard.");
      });
    return () => {
      current = false;
    };
  }, [range, attempt]);

  // The figures on screen belong to the range they were asked for; until the new ones arrive, say so.
  const loaded = data !== null && data.range.from === range.from && data.range.to === range.to;
  const none = { revenue: 0, orders: 0, profit: 0, expenses: 0, purchases: 0, net: 0 };
  const now = data?.totals ?? none;
  const prior = data?.previous ?? none;
  const cash = (data?.accounts ?? []).reduce((sum, account) => sum + account.balance, 0);
  const periodLabel = describeRange(range).toLowerCase();

  const hasSales = now.orders > 0;
  // Each segment has its own tone, so a glance says which one is open: revenue a touch cooler
  // than the usual blue, expenses a warm orange.
  const dark = themeName === "dark";
  const revenueTone = dark ? "#35b0ff" : "#0a73d4";
  const expenseTone = colors.playful;
  // Slices stay apart by lightness and hue, but all sit in the segment's family.
  const revenuePalette = dark
    ? [revenueTone, "#2cc4cf", "#7c97f0", "#62d0e8", "#a3b1f2"]
    : [revenueTone, "#0e9aa7", "#5b7cdb", "#35b8d6", "#8a9be0"];
  const expensePalette = dark
    ? [expenseTone, "#ffc35c", "#ef5a5a", "#ffa98a", "#d19a52"]
    : [expenseTone, "#f2a900", "#c92a2a", "#f48a5f", "#a8631a"];
  const hasExpenses = (data?.expenseCount ?? 0) > 0;

  // A category opens its list for the same dates, if this person may open that list.
  const listHref = (path: string, filter: Record<string, string>) =>
    canOpen(path)
      ? `${path}?${new URLSearchParams({ from: range.from, to: range.to, ...filter })}`
      : undefined;
  const spendingHref = (label: string) => {
    if (label !== PURCHASES_LABEL) return listHref("/expenses", { category: label });
    // The Expenses list leaves purchases out for someone who can't see them.
    return canOpen("/purchases") ? listHref("/expenses", { type: "purchase" }) : undefined;
  };

  // "Nothing here" is only true once the figures have arrived; until then, say what is happening.
  const waiting = error ? "Couldn't load this." : "Loading...";
  const emptyInRange = (text: string) => (loaded ? text : waiting);
  const emptyNow = (text: string) => (data ? text : waiting);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[4],
          flexWrap: "wrap",
        }}
      >
        <h1 style={{ ...textStyle("title1"), margin: 0 }}>Dashboard</h1>
        <DateRangePicker value={range} onChange={setRange} />
      </div>

      <section style={{ display: "flex", flexDirection: "column", gap: spacing[5] }}>
        <div
          role="tablist"
          aria-label="Overview"
          style={{
            display: "inline-flex",
            alignSelf: "flex-start",
            padding: 4,
            gap: 4,
            borderRadius: radius.md,
            background: colors.surfaceSunken,
          }}
        >
          {(["revenue", "expenses"] as const).map((key) => {
            const active = segment === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSegment(key)}
                style={{
                  ...textStyle("bodyMedium"),
                  border: "none",
                  cursor: "pointer",
                  minHeight: 40,
                  padding: `0 ${spacing[6]}px`,
                  borderRadius: radius.sm,
                  background: active ? colors.surfaceRaised : "transparent",
                  color: active ? (key === "revenue" ? revenueTone : expenseTone) : colors.inkMuted,
                }}
              >
                {key === "revenue" ? "Revenue" : "Expenses"}
              </button>
            );
          })}
        </div>

        {error && !loaded ? (
          <LoadError message={error} onRetry={() => setAttempt((count) => count + 1)} />
        ) : !loaded ? (
          <OverviewSkeleton />
        ) : segment === "revenue" ? (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  screen === "desktop" ? "minmax(280px, 1fr) minmax(0, 2fr)" : "minmax(0, 1fr)",
                gap: spacing[6],
                alignItems: "stretch",
              }}
            >
              <Card style={{ display: "flex", flexDirection: "column", ...phoneCard }}>
                <PeriodSummary
                  label="Total revenue"
                  accent={revenueTone}
                  upIsGood
                  current={now.revenue}
                  previous={prior.revenue}
                  days={rangeDays(range)}
                  previousRange={data?.previousRange}
                  periodLabel={periodLabel}
                />
              </Card>

              <Card style={phoneCard}>
                <CardHeader
                  title="Each day"
                  hint={`${shortDate(range.from)} to ${shortDate(range.to)}`}
                  href="/sales"
                />
                {hasSales ? (
                  <>
                    <div
                      style={{
                        display: "flex",
                        gap: spacing[5],
                        flexWrap: "wrap",
                        marginBottom: spacing[3],
                      }}
                    >
                      <Key color={revenueTone} label="This period" />
                      <Key color={colors.inkFaint} label="Period before" dashed />
                    </div>
                    <TrendChart
                      color={revenueTone}
                      data={data?.series ?? []}
                      previous={data?.previousSeries}
                    />
                  </>
                ) : (
                  <OverviewEmpty
                    icon="receipt"
                    title={`No sales in ${periodLabel}`}
                    text="Sales show up here day by day and by category. Try a longer date range, or make a sale."
                    actionHref="/point-of-sale"
                    actionLabel="Start a sale"
                  />
                )}
              </Card>
            </div>

            {hasSales ? (
              <CategoryBreakdownCard
                rows={(data?.categories ?? []).map((row) => ({
                  name: row.name,
                  amount: row.revenue,
                  units: row.units,
                  href: listHref("/sales", { category: row.name }),
                }))}
                periodLabel={periodLabel}
                colors={revenuePalette}
                emptyText={`Nothing sold in ${periodLabel}.`}
              />
            ) : null}
          </>
        ) : (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  screen === "desktop" ? "minmax(280px, 1fr) minmax(0, 2fr)" : "minmax(0, 1fr)",
                gap: spacing[6],
                alignItems: "stretch",
              }}
            >
              <Card style={{ display: "flex", flexDirection: "column", ...phoneCard }}>
                <PeriodSummary
                  label="Total expenses"
                  accent={expenseTone}
                  upIsGood={false}
                  current={now.expenses + now.purchases}
                  previous={prior.expenses + prior.purchases}
                  detail={`Bills ${formatPrice(now.expenses)} · Purchases ${formatPrice(now.purchases)}`}
                  days={rangeDays(range)}
                  previousRange={data?.previousRange}
                  periodLabel={periodLabel}
                />
              </Card>

              <Card style={phoneCard}>
                <CardHeader
                  title="Each day"
                  hint={`${shortDate(range.from)} to ${shortDate(range.to)}`}
                  href="/expenses"
                />
                {hasExpenses ? (
                  <>
                    <div
                      style={{
                        display: "flex",
                        gap: spacing[5],
                        flexWrap: "wrap",
                        marginBottom: spacing[3],
                      }}
                    >
                      <Key color={expenseTone} label="This period" />
                      <Key color={colors.inkFaint} label="Period before" dashed />
                    </div>
                    <TrendChart
                      color={expenseTone}
                      data={data?.spendingSeries ?? []}
                      previous={data?.previousSpendingSeries}
                      noun={["bill or purchase", "bills and purchases"]}
                      label="Spending by day"
                    />
                  </>
                ) : (
                  <OverviewEmpty
                    icon="card"
                    title={`No expenses in ${periodLabel}`}
                    text="Rent, salaries, bills, stock - add what you spend and you will see where the money goes."
                    actionHref="/expenses"
                    actionLabel="Add an expense"
                  />
                )}
              </Card>
            </div>

            {hasExpenses ? (
              <CategoryBreakdownCard
                rows={(data?.spending ?? []).map((row) => ({
                  name: row.label,
                  amount: row.value,
                  href: spendingHref(row.label),
                }))}
                periodLabel={periodLabel}
                emptyText={`No expenses in ${periodLabel}.`}
                colors={expensePalette}
                title="Spending by category"
                hint="Money spent,"
                totalLabel="Total expenses"
                amountLabel="SPENT"
              />
            ) : null}

            {(data?.owedToVendors ?? 0) > 0 ? (
              <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                You still owe vendors {formatPrice(data?.owedToVendors ?? 0)} for unpaid purchases.
              </div>
            ) : null}
          </>
        )}
      </section>

      {/* Splits the chosen segment from the cards below, which don't change with it. */}
      <hr
        style={{
          width: "100%",
          margin: `${spacing[2]}px 0`,
          border: "none",
          borderTop: `1px solid ${colors.border}`,
        }}
      />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(340px, 100%), 1fr))",
          gap: spacing[6],
          alignItems: "stretch",
        }}
      >
        <Card style={phoneCard}>
          <CardHeader title="Top products" hint={`By revenue, ${periodLabel}`} href="/sales" />
          <BarList
            data={(data?.topProducts ?? []).map((item) => ({
              label: item.label,
              value: item.value,
              detail: `${item.units} ${item.units === 1 ? "unit" : "units"} sold`,
            }))}
            emptyText={emptyInRange(`Nothing sold in ${periodLabel}.`)}
          />
        </Card>
        <Card
          style={{
            display: "flex",
            flexDirection: "column",
            ...phoneCard,
          }}
        >
          <CardHeader
            title="Money in your accounts"
            href="/settings/transfers"
            linkText="Transfer"
          />
          <div style={{ ...textStyle("title1"), color: cash < 0 ? colors.danger : colors.ink }}>
            {formatPrice(cash)}
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: spacing[5] }}>
            {(data?.accounts ?? []).map((account, index) => (
              <div
                key={account.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: spacing[4],
                  padding: `${spacing[3]}px 0`,
                  borderTop: index === 0 ? `1px solid ${colors.border}` : "none",
                  borderBottom: `1px solid ${colors.border}`,
                }}
              >
                <span style={{ ...textStyle("body"), color: colors.ink }}>
                  {account.name} {account.scope === "global" ? <Badge>All stores</Badge> : null}{" "}
                  {account.balance < 0 ? <Badge tone="danger">Check entries</Badge> : null}
                </span>
                <span
                  style={{
                    ...textStyle("data"),
                    color: account.balance < 0 ? colors.danger : colors.ink,
                  }}
                >
                  {formatPrice(account.balance)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(340px, 100%), 1fr))",
          gap: spacing[6],
          alignItems: "stretch",
        }}
      >
        <Card style={phoneCard}>
          <CardHeader
            title="Running low"
            hint={`${data?.lowStockAt ?? 10} or fewer left`}
            href="/stocks"
            linkText="Stocks"
          />
          {(data?.lowStock ?? []).length === 0 ? (
            <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>
              {emptyNow("Everything is well stocked.")}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {(data?.lowStock ?? []).map((item, index) => (
                <div
                  key={`${item.name}-${item.sku}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: spacing[4],
                    minHeight: 56,
                    borderTop: index === 0 ? `1px solid ${colors.border}` : "none",
                    borderBottom: `1px solid ${colors.border}`,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ ...textStyle("body"), color: colors.ink }}>{item.name}</div>
                    <div style={{ ...textStyle("dataSmall"), color: colors.inkMuted }}>
                      {item.sku}
                    </div>
                  </div>
                  <Badge
                    tone={item.quantity === 0 ? "danger" : "warning"}
                    style={{ flexShrink: 0, whiteSpace: "nowrap" }}
                  >
                    {item.quantity === 0 ? "Out of stock" : `${item.quantity} left`}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card style={phoneCard}>
          <CardHeader title="Recent sales" href="/sales" />
          {(data?.recentSales ?? []).length === 0 ? (
            <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>
              {emptyNow("No sales yet.")}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {(data?.recentSales ?? []).map((sale, index) => {
                const rowStyle = {
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: spacing[4],
                  minHeight: 56,
                  borderTop: index === 0 ? `1px solid ${colors.border}` : "none",
                  borderBottom: `1px solid ${colors.border}`,
                  color: colors.ink,
                  textDecoration: "none",
                  borderRadius: radius.sm,
                } as const;
                const row = (
                  <>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ ...textStyle("body"), color: colors.ink }}>
                        {sale.customerName ?? "Walk-in customer"}
                      </div>
                      <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                        <span style={textStyle("dataSmall")}>{sale.number}</span> ·{" "}
                        {shortDate(sale.day)}
                      </div>
                    </div>
                    <span style={{ ...textStyle("data"), color: colors.ink }}>
                      {formatPrice(sale.total)}
                    </span>
                  </>
                );
                // The sale itself is a Sales page - only a role that has Sales gets the link.
                return canOpen("/sales") ? (
                  <Link
                    key={sale.id}
                    href={`/sales/${encodeURIComponent(sale.id)}`}
                    style={rowStyle}
                  >
                    {row}
                  </Link>
                ) : (
                  <div key={sale.id} style={rowStyle}>
                    {row}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
