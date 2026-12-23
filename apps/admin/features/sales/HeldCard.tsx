"use client";

import type { CategoryResponse } from "../../lib/catalogue";
import { useTheme } from "@zenzoo/design-tokens";
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
  textStyle,
  useScreenSize,
} from "@zenzoo/ui-web";
import { useEffect, useState, type ReactNode } from "react";
import AddStockSheet, { type StockFormInput } from "../../components/AddStockSheet";
import { lookupCategories, lookupUnits } from "../../lib/lookups";
import { createProduct } from "../../lib/realProducts";
import {
  retryHeldSale,
  settleHeldSale,
  type HeldSale,
  type HeldSaleChoices,
  type Swap,
} from "../../lib/saleAttention";
import { formatPrice } from "../../lib/stock-display";
import type { Unit } from "../settings/units";

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
    : "Unknown time";

interface HeldCardProps {
  held: HeldSale;
  /** Sales: edit - Try again, choose stand-ins, Mark as settled. */
  canAct: boolean;
  /** Stocks: edit - create a missing item from here. */
  canCreateItem: boolean;
  /** Settings: edit - add a unit or category while creating an item. */
  canCreateLookups: boolean;
  /** The store's items and methods to choose from; null while loading or when not needed. */
  choices: HeldSaleChoices | null;
  /** Loads the choices again, e.g. after an item is created here. */
  reloadChoices: () => Promise<void>;
  onDone: (message: string) => void;
}

/**
 * A till sale the server couldn't save (docs/needs-attention-actions.md, B1-B3). A missing item or
 * payment method can be swapped for one of the store's own (or a new item made) before trying
 * again. The till's copy is never changed; the server keeps what was swapped, with who and when.
 */
export default function HeldCard({
  held,
  canAct,
  canCreateItem,
  canCreateLookups,
  choices,
  reloadChoices,
  onDone,
}: HeldCardProps) {
  const { colors, spacing, radius } = useTheme();
  const isMobile = useScreenSize() === "mobile";
  const phoneButton = isMobile ? { flex: "1 1 auto", paddingInline: spacing[3] } : undefined;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [settling, setSettling] = useState(false);
  const [note, setNote] = useState("");
  const [settleError, setSettleError] = useState<string | null>(null);
  // Stand-ins chosen, keyed by the till's item / method id.
  const [itemFor, setItemFor] = useState<Record<string, string>>({});
  const [methodFor, setMethodFor] = useState<Record<string, string>>({});
  const [creatingFor, setCreatingFor] = useState<HeldSale["lines"][number] | null>(null);

  const missingItems = [
    ...new Map(held.lines.filter((l) => l.missing).map((l) => [l.variantId, l])).values(),
  ];
  const missingMethods = [
    ...new Map(held.payments.filter((p) => p.missing).map((p) => [p.methodId, p])).values(),
  ];
  const needsChoice = missingItems.length > 0 || missingMethods.length > 0;
  const allChosen =
    missingItems.every((line) => itemFor[line.variantId]) &&
    missingMethods.every((payment) => methodFor[payment.methodId]);

  const itemOptions = (choices?.items ?? []).map((item) => ({
    value: item.variantId,
    label: `${item.name} · ${formatPrice(Number(item.price))} / ${item.unit}`,
  }));
  const methodOptions = (choices?.methods ?? []).map((method) => ({
    value: method.id,
    label: method.accountName ? `${method.name} → ${method.accountName}` : method.name,
  }));

  async function retry() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const swaps: { items: Swap[]; methods: Swap[] } = {
      items: missingItems.map((line) => ({ from: line.variantId, to: itemFor[line.variantId]! })),
      methods: missingMethods.map((p) => ({ from: p.methodId, to: methodFor[p.methodId]! })),
    };
    const result = await retryHeldSale(held.id, swaps);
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

  const label = (text: string) => (
    <div style={{ ...textStyle("caption"), color: colors.inkMuted, textTransform: "uppercase" }}>
      {text}
    </div>
  );

  /** One row of the bill: what it is on the left, the amount on the right, a picker under it. */
  const billRow = (
    key: string,
    title: ReactNode,
    detail: string | null,
    amount: string,
    picker: ReactNode,
  ) => (
    <div
      key={key}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: spacing[2],
        paddingBlock: spacing[3],
        borderTop: `1px solid ${colors.border}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: spacing[3] }}>
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: spacing[2],
            ...textStyle("body"),
            color: colors.ink,
          }}
        >
          {title}
          {detail ? (
            <span style={{ ...textStyle("callout"), color: colors.inkMuted }}>{detail}</span>
          ) : null}
        </div>
        <span style={{ ...textStyle("data"), color: colors.ink }}>{amount}</span>
      </div>
      {picker ? (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: spacing[3] }}>
          <span style={{ ...textStyle("callout"), color: colors.inkMuted }}>Use instead</span>
          <div style={{ flex: 1, minWidth: "min(240px, 100%)", maxWidth: 420 }}>{picker}</div>
        </div>
      ) : null}
    </div>
  );

  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: spacing[5] }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: spacing[3],
        }}
      >
        <div>
          <div style={{ ...textStyle("headline"), color: colors.ink }}>
            Receipt {held.receiptNumber ?? "unknown"}
          </div>
          <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
            Sold {when(held.soldAt)} on {held.tillName} · reached the server {when(held.receivedAt)}
          </div>
        </div>
        {held.total ? (
          <span style={{ ...textStyle("title3"), color: colors.ink }}>
            {formatPrice(Number(held.total))}
          </span>
        ) : null}
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: spacing[3],
          padding: spacing[4],
          borderRadius: radius.md,
          backgroundColor: colors.surfaceSunken,
        }}
      >
        <Badge tone="warning">Not saved</Badge>
        <span style={{ ...textStyle("callout"), color: colors.ink }}>{held.reason}</span>
      </div>

      <div>
        {label("Items")}
        {held.lines.map((line, index) => {
          const first = held.lines.findIndex((l) => l.variantId === line.variantId) === index;
          return billRow(
            `line-${index}`,
            <>
              <span>{line.name}</span>
              {line.missing ? <Badge tone="danger">Not in this store</Badge> : null}
            </>,
            `${line.quantity} × ${formatPrice(Number(line.unitPrice))}`,
            formatPrice(line.quantity * Number(line.unitPrice)),
            line.missing && first && canAct ? (
              <Select
                aria-label={`Item to use for ${line.name}`}
                placeholder={choices ? "Choose an item" : "Loading items..."}
                disabled={!choices || busy}
                options={itemOptions}
                value={itemFor[line.variantId] ?? ""}
                onChange={(value) =>
                  setItemFor((current) => ({ ...current, [line.variantId]: value }))
                }
                creatable={canCreateItem}
                createLabel="Create item"
                onCreateRequest={canCreateItem ? () => setCreatingFor(line) : undefined}
              />
            ) : null,
          );
        })}
      </div>

      <div>
        {label("Paid by")}
        {held.payments.length === 0
          ? billRow("none", <span>Nothing paid</span>, null, formatPrice(0), null)
          : held.payments.map((payment, index) => {
              const first =
                held.payments.findIndex((p) => p.methodId === payment.methodId) === index;
              return billRow(
                `pay-${index}`,
                <>
                  <span>{payment.name}</span>
                  {payment.missing ? (
                    <Badge tone="danger">Can&apos;t be used in this store</Badge>
                  ) : null}
                </>,
                null,
                formatPrice(Number(payment.amount)),
                payment.missing && first && canAct ? (
                  <Select
                    aria-label={`Payment method to use for ${payment.name}`}
                    placeholder={choices ? "Choose a payment method" : "Loading payment methods..."}
                    disabled={!choices || busy}
                    options={methodOptions}
                    value={methodFor[payment.methodId] ?? ""}
                    onChange={(value) =>
                      setMethodFor((current) => ({ ...current, [payment.methodId]: value }))
                    }
                  />
                ) : null,
              );
            })}
      </div>

      {message ? (
        <div style={{ ...textStyle("callout"), color: colors.danger }}>{message}</div>
      ) : null}

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[3],
          paddingTop: spacing[4],
          borderTop: `1px solid ${colors.border}`,
        }}
      >
        <div
          style={{
            ...textStyle("footnote"),
            color: colors.inkMuted,
            flex: 1,
            minWidth: "min(240px, 100%)",
          }}
        >
          No stock or money has moved yet.
          {needsChoice && canAct
            ? allChosen
              ? " Saving records the sale with your choices; the till's own copy is kept."
              : " Choose what to use instead of each missing one to save it."
            : ""}
        </div>
        {canAct ? (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: spacing[3],
              width: isMobile ? "100%" : undefined,
            }}
          >
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              style={phoneButton}
              onClick={() => {
                setNote("");
                setSettleError(null);
                setSettling(true);
              }}
            >
              Mark as settled
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={busy || !allChosen}
              style={phoneButton}
              onClick={() => void retry()}
            >
              {busy ? "Working..." : needsChoice ? "Save with these" : "Try again"}
            </Button>
          </div>
        ) : null}
      </div>

      <Modal open={settling} onClose={() => setSettling(false)}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: spacing[4],
            minWidth: isMobile ? undefined : 320,
          }}
        >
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

      {canCreateItem ? (
        <CreateMissingItem
          line={creatingFor}
          existingNames={(choices?.items ?? []).map((item) => item.name)}
          canCreateLookups={canCreateLookups}
          onClose={() => setCreatingFor(null)}
          onCreated={async (variantId) => {
            const line = creatingFor;
            setCreatingFor(null);
            await reloadChoices();
            if (line) setItemFor((current) => ({ ...current, [line.variantId]: variantId }));
          }}
        />
      ) : null}
    </Card>
  );
}

/** The usual new-product sheet, started with the till's name and price for the missing item. */
function CreateMissingItem({
  line,
  existingNames,
  canCreateLookups,
  onClose,
  onCreated,
}: {
  line: HeldSale["lines"][number] | null;
  existingNames: string[];
  canCreateLookups: boolean;
  onClose: () => void;
  onCreated: (variantId: string) => Promise<void>;
}) {
  const [units, setUnits] = useState<Unit[]>([]);
  const [categories, setCategories] = useState<CategoryResponse[]>([]);
  const open = line !== null;

  // The lists are fetched when the sheet opens, not with the page.
  useEffect(() => {
    if (!open) return;
    void lookupUnits().then(setUnits);
    void lookupCategories().then(setCategories);
  }, [open]);

  async function submit(input: StockFormInput): Promise<{ sku: string; error: string } | null> {
    const result = await createProduct({
      name: input.name,
      variantName: input.hasVariants ? input.variantName : undefined,
      sku: input.sku || undefined,
      basePrice: input.price,
      gstRate: input.gstRate,
      gstIncluded: input.gstIncluded,
      hsnCode: input.hsnCode,
      description: input.description,
      unitId: input.unitId,
      categoryId: input.categoryId,
      openingQuantity: input.openingQuantity || undefined,
      openingUnitCost: input.openingQuantity ? input.openingUnitCost : undefined,
    });
    if (typeof result === "string") return { sku: input.sku, error: result };
    await onCreated(result.variants[0]!.id);
    return null;
  }

  return (
    <AddStockSheet
      open={open}
      prefill={line ? { name: line.name, price: line.unitPrice } : null}
      existingNames={existingNames}
      units={units}
      onUnitsChanged={setUnits}
      categories={categories}
      canCreateUnit={canCreateLookups}
      canCreateCategory={canCreateLookups}
      onCategoryCreated={(row) => setCategories((current) => [...current, row])}
      onClose={onClose}
      onSubmit={submit}
    />
  );
}
