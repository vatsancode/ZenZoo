"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Badge, Button, Card, Input, LoadError, Modal, Notice, textStyle } from "@zenzoo/ui-web";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import { useAccess } from "../../lib/access";
import {
  getSaleAttention,
  retryHeldSale,
  settleHeldSale,
  type HeldSale,
  type SaleAttention as Attention,
} from "../../lib/saleAttention";
import { formatPrice } from "../../lib/stock-display";
import FlagCard from "./FlagCard";

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
    : "Unknown time";

/**
 * Till sales that need someone to look: sales the server flagged, sales it held because they
 * couldn't be saved, and stock still owed to till sales (docs/pos-step-e-logic.md).
 */
export default function SaleAttention() {
  const { colors, spacing } = useTheme();
  const { can } = useAccess();
  const canAct = can("sales", "edit");
  const [data, setData] = useState<Attention | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoadError(null);
    getSaleAttention()
      .then(setData)
      .catch((reason: unknown) =>
        setLoadError(reason instanceof Error ? reason.message : "Couldn't load this list."),
      );
  }, []);
  useEffect(load, [load]);

  const heading = (text: string, count: number) => (
    <h2 style={{ ...textStyle("title3"), color: colors.ink, margin: 0 }}>
      {text} <span style={{ color: colors.inkMuted }}>· {count}</span>
    </h2>
  );
  const empty = (text: string) => (
    <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>{text}</div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[8] }}>
      <PageHeader
        title="Needs attention"
        subtitle="Till sales the server noted, held or is still owed stock for."
        backHref="/sales"
        backLabel="Back to sales"
      />
      {notice ? <Notice>{notice}</Notice> : null}
      {loadError ? <LoadError message={loadError} onRetry={load} /> : null}
      {!data && !loadError ? (
        <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>Loading...</div>
      ) : null}

      {data ? (
        <>
          <section style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
            {heading("Flagged sales", data.flagged.length)}
            {data.flagged.length === 0
              ? empty("Nothing flagged. Till sales the server noticed something about appear here.")
              : data.flagged.map((sale) => (
                  <Card
                    key={sale.saleId}
                    style={{ display: "flex", flexDirection: "column", gap: spacing[3] }}
                  >
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: spacing[3],
                      }}
                    >
                      <div>
                        <Link
                          href={`/sales/${encodeURIComponent(sale.saleId)}`}
                          style={{ ...textStyle("headline"), color: colors.accent }}
                        >
                          Sale {sale.number ?? sale.printedNumber ?? ""}
                        </Link>
                        <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                          {when(sale.soldAt)}
                          {sale.tillName ? ` · ${sale.tillName}` : ""} ·{" "}
                          {formatPrice(Number(sale.total))}
                        </div>
                      </div>
                      {sale.status === "voided" ? <Badge tone="danger">Cancelled</Badge> : null}
                    </div>
                    {sale.flags.map((flag) => (
                      <FlagCard
                        key={flag.id}
                        flag={flag}
                        canCheck={canAct}
                        onChecked={() => {
                          setNotice("Marked as checked.");
                          load();
                        }}
                      />
                    ))}
                  </Card>
                ))}
          </section>

          <section style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
            {heading("Held sales", data.held.length)}
            {data.held.length === 0
              ? empty("No held sales. A till sale the server couldn't save appears here.")
              : data.held.map((held) => (
                  <HeldCard
                    key={held.id}
                    held={held}
                    canAct={canAct}
                    onDone={(message) => {
                      setNotice(message);
                      load();
                    }}
                  />
                ))}
          </section>

          <section style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
            {heading("Stock still owed", data.owed.length)}
            {data.owed.length === 0 ? (
              empty("No stock is owed to till sales.")
            ) : (
              <Card style={{ display: "flex", flexDirection: "column", gap: spacing[3] }}>
                <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                  Sold on a till before the stock was recorded. Each closes by itself when the stock
                  is received, added or counted.
                </div>
                {data.owed.map((row) => (
                  <div
                    key={row.shortfallId}
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      justifyContent: "space-between",
                      gap: spacing[3],
                      ...textStyle("body"),
                      color: colors.ink,
                    }}
                  >
                    <span>
                      {row.itemName} ·{" "}
                      <Link
                        href={`/sales/${encodeURIComponent(row.saleId)}`}
                        style={{ color: colors.accent }}
                      >
                        Sale {row.saleNumber ?? ""}
                      </Link>
                    </span>
                    <span>
                      {row.owed} {row.unit} owed since {when(row.since)}
                    </span>
                  </div>
                ))}
              </Card>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

function HeldCard({
  held,
  canAct,
  onDone,
}: {
  held: HeldSale;
  canAct: boolean;
  onDone: (message: string) => void;
}) {
  const { colors, spacing } = useTheme();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [settling, setSettling] = useState(false);
  const [note, setNote] = useState("");
  const [settleError, setSettleError] = useState<string | null>(null);

  async function retry() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const result = await retryHeldSale(held.id);
    setBusy(false);
    if (!result.ok) {
      setMessage(result.error);
      return;
    }
    const { outcome, saleNumber, reason } = result.data;
    if (outcome === "saved") onDone(`Saved as sale ${saleNumber ?? ""}.`);
    else if (outcome === "already_resolved") onDone("Someone has already dealt with this sale.");
    else if (outcome === "retry") setMessage(reason ?? "The server is busy. Try again shortly.");
    else setMessage(`Still can't be saved: ${reason ?? "no reason given"}`);
  }

  async function settle() {
    if (busy) return;
    setBusy(true);
    setSettleError(null);
    const result = await settleHeldSale(held.id, note);
    setBusy(false);
    if (!result.ok) {
      setSettleError(result.error);
      return;
    }
    setSettling(false);
    onDone("Marked as settled.");
  }

  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: spacing[3] }}>
      <div>
        <div style={{ ...textStyle("headline"), color: colors.ink }}>
          Receipt {held.receiptNumber ?? "unknown"}
          {held.total ? ` · ${formatPrice(Number(held.total))}` : ""}
        </div>
        <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
          Sold {when(held.soldAt)} on {held.tillName} · held {when(held.receivedAt)}
        </div>
      </div>
      <div style={{ ...textStyle("callout"), color: colors.warning }}>{held.reason}</div>
      <div style={{ ...textStyle("callout"), color: colors.ink }}>
        {held.lines.map((line, index) => (
          <div key={index}>
            {line.quantity} × {line.name} at {formatPrice(Number(line.unitPrice))}
          </div>
        ))}
        <div style={{ color: colors.inkMuted }}>
          Paid by{" "}
          {held.payments.length
            ? held.payments.map((p) => `${p.name} ${formatPrice(Number(p.amount))}`).join(" + ")
            : "nothing"}
        </div>
      </div>
      <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
        No stock or money has moved for this sale.
      </div>
      {message ? (
        <div style={{ ...textStyle("callout"), color: colors.danger }}>{message}</div>
      ) : null}
      {canAct ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: spacing[3] }}>
          <Button type="button" variant="primary" disabled={busy} onClick={() => void retry()}>
            {busy ? "Working..." : "Try again"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => {
              setNote("");
              setSettleError(null);
              setSettling(true);
            }}
            style={{ backgroundColor: "transparent", border: `1px solid ${colors.border}` }}
          >
            Mark as settled
          </Button>
        </div>
      ) : null}

      <Modal open={settling} onClose={() => setSettling(false)}>
        <div style={{ display: "flex", flexDirection: "column", gap: spacing[4], minWidth: 320 }}>
          <h3 style={{ ...textStyle("title3"), color: colors.ink, margin: 0 }}>
            Mark receipt {held.receiptNumber ?? ""} as settled?
          </h3>
          <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>
            Use this when the sale was dealt with another way, for example entered by hand. No stock
            or money moves.
          </div>
          <Input
            aria-label="How it was dealt with"
            placeholder="How it was dealt with"
            maxLength={500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          {settleError ? (
            <div style={{ ...textStyle("footnote"), color: colors.danger }}>{settleError}</div>
          ) : null}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: spacing[3] }}>
            <Button type="button" variant="secondary" onClick={() => setSettling(false)}>
              Keep it
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={busy || note.trim() === ""}
              onClick={() => void settle()}
            >
              Mark as settled
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}
