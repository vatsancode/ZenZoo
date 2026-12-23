"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Badge,
  Card,
  Chips,
  LoadError,
  Notice,
  Skeleton,
  Table,
  Tabs,
  textStyle,
} from "@zenzoo/ui-web";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import PageHeader from "../../components/PageHeader";
import { useAccess } from "../../lib/access";
import {
  getHeldSaleChoices,
  getSaleAttention,
  type FlaggedSale,
  type HeldSaleChoices,
  type OwedStock,
  type SaleAttention as Attention,
} from "../../lib/saleAttention";
import { formatPrice } from "../../lib/stock-display";
import FlagCard from "./FlagCard";
import { FLAG_TITLE } from "./flagWords";
import HeldCard from "./HeldCard";

type Section = "held" | "flagged" | "owed";

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
    : "Unknown time";

/** What each tab holds and what the person is expected to do there. */
const SECTION_HELP: Record<Section, string> = {
  held: "The till made these sales, but the server couldn't save them, so no stock or money has moved yet. Each one needs someone to fix it.",
  flagged:
    "Saved and counted as usual. The server noticed something odd when the till sent them. Have a look and mark each one as checked.",
  owed: "Sold on a till before the stock was recorded. Each line closes by itself when the stock is received, added or counted.",
};

/**
 * Till sales that need someone to look: sales the server couldn't save (held), sales it saved but
 * noticed something about (flagged), and stock still owed to till sales (docs/pos-step-e-logic.md,
 * docs/needs-attention-actions.md).
 */
export default function SaleAttention() {
  const { colors, spacing } = useTheme();
  const { can } = useAccess();
  const canAct = can("sales", "edit");
  const canCreateItem = can("stocks", "edit");
  const canCreateLookups = can("settings", "edit");
  const [data, setData] = useState<Attention | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [section, setSection] = useState<Section | null>(null);
  const [kind, setKind] = useState("all");

  const load = useCallback(() => {
    setLoadError(null);
    getSaleAttention()
      .then(setData)
      .catch((reason: unknown) =>
        setLoadError(reason instanceof Error ? reason.message : "Couldn't load this list."),
      );
  }, []);
  useEffect(load, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  // The store's items and methods, fetched only when a held sale has something missing.
  const [choices, setChoices] = useState<HeldSaleChoices | null>(null);
  const needsChoices =
    canAct &&
    (data?.held ?? []).some(
      (h) => h.lines.some((l) => l.missing) || h.payments.some((p) => p.missing),
    );
  const loadChoices = useCallback(
    () =>
      getHeldSaleChoices()
        .then(setChoices)
        .catch((reason: unknown) =>
          setNotice(
            reason instanceof Error ? reason.message : "Couldn't load the items to choose from.",
          ),
        ),
    [],
  );
  useEffect(() => {
    if (needsChoices && !choices) void loadChoices();
  }, [needsChoices, choices, loadChoices]);

  const counts: Record<Section, number> = {
    held: data?.held.length ?? 0,
    flagged: data?.flagged.length ?? 0,
    owed: data?.owed.length ?? 0,
  };
  // Opens on the most urgent list that has something in it.
  const shown: Section =
    section ??
    (counts.held > 0 ? "held" : counts.flagged > 0 ? "flagged" : counts.owed > 0 ? "owed" : "held");

  const done = (message: string) => {
    setNotice(message);
    load();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      <PageHeader
        title="Needs attention"
        subtitle="Till sales the server couldn't save, noticed something about, or still owes stock for."
        backHref="/sales"
        backLabel="Back to sales"
      />
      {notice ? <Notice>{notice}</Notice> : null}
      {loadError ? <LoadError message={loadError} onRetry={load} /> : null}

      {!data && !loadError ? (
        <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
          <Skeleton text="title3" width="40%" />
          <Skeleton variant="block" />
          <Skeleton variant="block" />
        </div>
      ) : null}

      {data ? (
        <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
          <Tabs
            aria-label="What needs attention"
            value={shown}
            onChange={(id) => setSection(id as Section)}
            tabs={[
              { id: "held", label: `Held · ${counts.held}` },
              { id: "flagged", label: `Flagged · ${counts.flagged}` },
              { id: "owed", label: `Stock owed · ${counts.owed}` },
            ]}
          />
          <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>
            {SECTION_HELP[shown]}
          </div>

          {shown === "held" ? (
            data.held.length === 0 ? (
              <AllClear
                title="No held sales"
                text="When a till sale can't be saved, for example because an item was deleted, it shows up here."
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
                {data.held.map((held) => (
                  <HeldCard
                    key={held.id}
                    held={held}
                    canAct={canAct}
                    canCreateItem={canCreateItem}
                    canCreateLookups={canCreateLookups}
                    choices={choices}
                    reloadChoices={loadChoices}
                    onDone={done}
                  />
                ))}
              </div>
            )
          ) : null}

          {shown === "flagged" ? (
            <FlaggedList
              sales={data.flagged}
              kind={kind}
              onKind={setKind}
              canAct={canAct}
              onChecked={() => done("Marked as checked.")}
            />
          ) : null}

          {shown === "owed" ? <OwedList rows={data.owed} /> : null}
        </div>
      ) : null}
    </div>
  );
}

function AllClear({ title, text }: { title: string; text: string }) {
  const { colors, spacing } = useTheme();
  return (
    <Card
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: spacing[2],
        paddingBlock: spacing[12],
        textAlign: "center",
      }}
    >
      <Badge tone="success">All clear</Badge>
      <div style={{ ...textStyle("headline"), color: colors.ink }}>{title}</div>
      <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>{text}</div>
    </Card>
  );
}

function SaleLink({ id, children }: { id: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <Link
      href={`/sales/${encodeURIComponent(id)}`}
      style={{ color: colors.accent, textDecoration: "none" }}
    >
      {children}
    </Link>
  );
}

function FlaggedList({
  sales,
  kind,
  onKind,
  canAct,
  onChecked,
}: {
  sales: FlaggedSale[];
  kind: string;
  onKind: (kind: string) => void;
  canAct: boolean;
  onChecked: () => void;
}) {
  const { colors, spacing } = useTheme();

  if (sales.length === 0) {
    return (
      <AllClear
        title="Nothing flagged"
        text="When the server notices something odd about a till sale, such as a changed price, it shows up here."
      />
    );
  }

  // One chip per kind of flag present, with how many sales have it.
  const perKind = new Map<string, number>();
  for (const sale of sales) {
    for (const flag of sale.flags) perKind.set(flag.kind, (perKind.get(flag.kind) ?? 0) + 1);
  }
  const active = kind === "all" || perKind.has(kind) ? kind : "all";
  const visible =
    active === "all" ? sales : sales.filter((sale) => sale.flags.some((f) => f.kind === active));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
      {perKind.size > 1 ? (
        <Chips
          aria-label="Show flags of one kind"
          value={active}
          onChange={onKind}
          options={[
            { value: "all", label: `All · ${sales.length}` },
            ...[...perKind.entries()].map(([value, count]) => ({
              value,
              label: `${FLAG_TITLE[value] ?? "Other"} · ${count}`,
            })),
          ]}
        />
      ) : null}

      {visible.map((sale) => {
        const flags = active === "all" ? sale.flags : sale.flags.filter((f) => f.kind === active);
        return (
          <Card
            key={sale.saleId}
            style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "baseline",
                justifyContent: "space-between",
                gap: spacing[3],
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "baseline",
                  gap: spacing[3],
                }}
              >
                <span style={{ ...textStyle("headline") }}>
                  <SaleLink id={sale.saleId}>
                    Sale {sale.number ?? sale.printedNumber ?? ""}
                  </SaleLink>
                </span>
                <span style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                  {when(sale.soldAt)}
                  {sale.tillName ? ` · ${sale.tillName}` : ""}
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: spacing[3] }}>
                {sale.status === "voided" ? <Badge tone="danger">Cancelled</Badge> : null}
                <span style={{ ...textStyle("data"), color: colors.ink }}>
                  {formatPrice(Number(sale.total))}
                </span>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: spacing[2] }}>
              {flags.map((flag) => (
                <FlagCard key={flag.id} flag={flag} canCheck={canAct} onChecked={onChecked} />
              ))}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

function OwedList({ rows }: { rows: OwedStock[] }) {
  const { colors } = useTheme();
  if (rows.length === 0) {
    return (
      <AllClear
        title="No stock owed"
        text="When a till sells more than the recorded stock, the difference is listed here until it's received or counted."
      />
    );
  }
  return (
    <Table
      rows={rows}
      getRowKey={(row) => row.shortfallId}
      columns={[
        { key: "item", header: "Item", phone: "title", render: (row) => row.itemName },
        {
          key: "sale",
          header: "Sale",
          render: (row) => <SaleLink id={row.saleId}>{row.saleNumber ?? "Sale"}</SaleLink>,
        },
        {
          key: "owed",
          header: "Owed",
          phone: "aside",
          align: "right",
          render: (row) => (
            <span style={{ ...textStyle("data") }}>
              {row.owed} {row.unit}
            </span>
          ),
        },
        {
          key: "since",
          header: "Since",
          render: (row) => (
            <span style={{ ...textStyle("callout"), color: colors.inkMuted }}>
              {when(row.since)}
            </span>
          ),
        },
      ]}
    />
  );
}
