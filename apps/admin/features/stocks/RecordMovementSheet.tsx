"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Badge,
  Button,
  Chips,
  Input,
  Modal,
  NumberInput,
  Select,
  Sheet,
  textStyle,
} from "@zenzoo/ui-web";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { formatPrice } from "../../lib/stock-display";
import { MOVEMENT_ACTIONS, NEW_BATCH_ID, type Batch, type MovementAction } from "./stock-history";
import { quantityProblem, toPrice, unitCostProblem } from "./stock-validation";
import type { Unit } from "./stocks";
import FormField from "../../components/FormField";
import { useSingleFlight } from "../../lib/useSingleFlight";
import { addQuantities, subtractQuantity } from "@zenzoo/pricing";

export interface MovementInput {
  batchId: string;
  action: MovementAction;
  /** What the person typed: how many to remove or add, or how many there are now. */
  quantity: number;
  /** Cost per unit of a brand-new batch. Not set when working on an existing batch. */
  unitCost?: number;
  note: string;
}

interface RecordMovementSheetProps {
  open: boolean;
  onClose: () => void;
  /** Every batch of this item, newest first - including ones that have run out. */
  batches: Batch[];
  unit: Unit;
  /** The cost of the item's most recent batch, to start a new batch's cost with; null when there is none. */
  newBatchUnitCost: number | null;
  /** Returns an error message to show inline, or null/void on success. */
  onSubmit: (input: MovementInput) => string | null | void | Promise<string | null | void>;
}

// A change this big gets a second "are you sure" press before it's recorded.
const LARGE_VALUE = 25_000;

/** A caption, a control and an error, stacked the same way as FormField but for custom controls. */
function Group({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | null;
  children: ReactNode;
}) {
  const { colors, spacing } = useTheme();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[2], minWidth: 0 }}>
      <div style={{ ...textStyle("caption"), color: colors.inkMuted }}>{label}</div>
      {children}
      {error ? (
        <div style={{ ...textStyle("footnote"), color: colors.danger }} role="alert">
          {error}
        </div>
      ) : null}
    </div>
  );
}

export default function RecordMovementSheet({
  open,
  onClose,
  batches,
  unit,
  newBatchUnitCost,
  onSubmit,
}: RecordMovementSheetProps) {
  const { colors, radius, spacing } = useTheme();

  const [batchId, setBatchId] = useState("");
  const [action, setAction] = useState<MovementAction | "">("");
  const [quantity, setQuantity] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { busy: submitting, run: runRecord } = useSingleFlight();
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setBatchId("");
      setAction("");
      setQuantity("");
      setPurchasePrice("");
      setNote("");
      setTouched(false);
      setConfirming(false);
      setSubmitError(null);
    }
  }, [open]);

  // Any change to what's being recorded cancels a pending "are you sure" and clears a stale error.
  useEffect(() => {
    setConfirming(false);
    setSubmitError(null);
  }, [batchId, action, quantity]);

  const newBatchChosen = batchId === NEW_BATCH_ID;
  const batchOptions = useMemo(() => {
    const existing = batches.map((batch) => ({
      value: batch.id,
      // The barcode is in the label so a scanner can find a batch through the search box.
      label: `${batch.batchNo} · ${batch.barcode} · ${batch.remaining} ${unit} left`,
    }));
    // Only adding stock can start a new batch: there's nothing to remove or count in one.
    return action === "add" ? [{ value: NEW_BATCH_ID, label: "New batch" }, ...existing] : existing;
  }, [batches, unit, action]);

  // Adding defaults to a new batch; removing or counting defaults to the newest batch with stock.
  function defaultBatchFor(next: MovementAction): string {
    if (next === "add") return NEW_BATCH_ID;
    return (batches.find((row) => row.remaining > 0) ?? batches[0])?.id ?? "";
  }
  const actionOptions = MOVEMENT_ACTIONS.map((row) => ({ value: row.id, label: row.title }));
  const actionInfo = MOVEMENT_ACTIONS.find((row) => row.id === action);

  const batch = newBatchChosen ? undefined : batches.find((row) => row.id === batchId);
  // Where the quantity lands: an existing batch, or a new one that starts empty.
  const before = newBatchChosen ? 0 : batch?.remaining;
  // A new batch needs its own cost, at least ₹1: blank would have saved it at ₹0.
  const purchasePriceError = newBatchChosen ? unitCostProblem(purchasePrice) : null;
  const unitCost = newBatchChosen
    ? purchasePriceError
      ? undefined
      : toPrice(purchasePrice)
    : batch?.unitCost;
  const quantityNumber = Number(quantity);

  const batchError = batch || newBatchChosen ? null : "Choose a batch.";
  const actionError = action ? null : "Choose what you want to do.";
  const noteError = note.trim() === "" ? "Add a short note so we know what happened." : null;

  let quantityError = quantityProblem(quantity, unit, action === "count");
  if (!quantityError && batch) {
    if (action === "remove" && quantityNumber > batch.remaining) {
      quantityError =
        batch.remaining === 0
          ? "This batch has no stock left."
          : `Only ${batch.remaining} ${unit} left in this batch.`;
    }
    // A count that matches is still sent: it settles units a till sold before their stock was
    // recorded. The server says so when there is nothing to fix.
  }

  const valid = !batchError && !actionError && !noteError && !quantityError && !purchasePriceError;

  // How the batch changes, once everything needed to know is filled in.
  const delta =
    before !== undefined && action && !quantityError
      ? action === "remove"
        ? -quantityNumber
        : action === "add"
          ? quantityNumber
          : subtractQuantity(quantityNumber, before)
      : null;
  const value = unitCost !== undefined && delta !== null ? delta * unitCost : null;
  const isLarge =
    before !== undefined &&
    delta !== null &&
    value !== null &&
    (Math.abs(value) >= LARGE_VALUE || (delta <= -3 && -delta >= before * 0.5));

  function submit() {
    setTouched(true);
    if (!valid || !action || submitting) return;
    if (isLarge) {
      setConfirming(true);
      return;
    }
    void record();
  }

  // Runs the actual write - called directly for an ordinary change, or from
  // the confirmation popup once a large one has been double-checked.
  function record() {
    if (!action) return;
    return runRecord(async () => {
      const error = await onSubmit({
        batchId,
        action,
        quantity: quantityNumber,
        unitCost: newBatchChosen ? unitCost : undefined,
        note,
      });
      setConfirming(false);
      if (error) setSubmitError(error);
    });
  }

  // The result of what's about to be recorded, shown above the buttons once it can be worked out.
  const summary =
    before !== undefined && delta !== null && value !== null ? (
      <div
        aria-live="polite"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: spacing[4],
          marginBottom: spacing[4],
          padding: `${spacing[4]}px ${spacing[5]}px`,
          borderRadius: radius.lg,
          backgroundColor: colors.surfaceSunken,
        }}
      >
        <div>
          <div style={{ ...textStyle("caption"), color: colors.inkMuted }}>STOCK AFTER</div>
          <div style={{ ...textStyle("title2"), color: colors.ink, marginTop: spacing[1] }}>
            <span style={{ color: colors.inkMuted }}>{before}</span>
            <span aria-hidden="true" style={{ color: colors.inkMuted }}>
              {" → "}
            </span>
            {addQuantities(before, delta)} {unit}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            gap: spacing[2],
          }}
        >
          <Badge tone={delta < 0 ? "warning" : delta > 0 ? "success" : "neutral"}>
            {delta > 0 ? "+" : delta < 0 ? "−" : ""}
            {Math.abs(delta)} {unit}
          </Badge>
          <span style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
            {value < 0 ? "−" : "+"}
            {formatPrice(Math.abs(value))} at cost
          </span>
        </div>
      </div>
    ) : null;

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title="Record movement"
        width={560}
        footer={
          <div>
            {submitError ? (
              <div
                role="alert"
                style={{
                  ...textStyle("footnote"),
                  color: colors.danger,
                  marginBottom: spacing[3],
                }}
              >
                {submitError}
              </div>
            ) : null}
            {summary}
            <div style={{ display: "flex", gap: spacing[3] }}>
              <Button
                type="button"
                variant="secondary"
                onClick={onClose}
                disabled={submitting}
                style={{ flex: 1 }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="record-movement-form"
                variant="primary"
                disabled={submitting}
                style={{ flex: 2 }}
              >
                {submitting ? "Recording..." : "Record movement"}
              </Button>
            </div>
          </div>
        }
      >
        <form
          id="record-movement-form"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: spacing[8] }}>
            {/* What do you want to do */}
            <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
              <Group label="WHAT DO YOU WANT TO DO?" error={touched ? actionError : null}>
                <Chips
                  aria-label="What do you want to do"
                  columns={3}
                  options={actionOptions}
                  value={action}
                  onChange={(next) => {
                    setAction(next as MovementAction);
                    setBatchId(defaultBatchFor(next as MovementAction));
                    setQuantity("");
                    // Start with the latest batch's cost; it can be changed.
                    setPurchasePrice(newBatchUnitCost === null ? "" : String(newBatchUnitCost));
                  }}
                />
                {actionInfo ? (
                  <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                    {actionInfo.hint}
                  </div>
                ) : null}
              </Group>
            </div>

            {/* Which batch - after the action, since adding can start a new one */}
            {action ? (
              <FormField
                id="movement-batch"
                label="BATCH"
                span={12}
                error={touched ? batchError : null}
              >
                <Select
                  id="movement-batch"
                  options={batchOptions}
                  value={batchId}
                  onChange={setBatchId}
                  placeholder="Choose a batch"
                  searchable
                  aria-invalid={touched && batchError ? true : undefined}
                />
                <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                  {newBatchChosen
                    ? "A new batch is created with its own batch number and barcode."
                    : action === "add"
                      ? "Or pick an existing batch to add to. Scan its barcode to find it quickly."
                      : "Scan a batch barcode to find it quickly."}
                </div>
              </FormField>
            ) : null}

            {/* How many, and what that does to the batch */}
            {action && batchId ? (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  columnGap: spacing[3],
                  rowGap: spacing[6],
                  alignItems: "start",
                }}
              >
                <FormField
                  id="movement-quantity"
                  label={
                    action === "count"
                      ? `COUNTED IN THIS BATCH (${unit.toUpperCase()})`
                      : `HOW MANY (${unit.toUpperCase()})`
                  }
                  span={newBatchChosen ? 1 : 2}
                  error={touched ? quantityError : null}
                >
                  <NumberInput
                    id="movement-quantity"
                    decimals={3}
                    autoComplete="off"
                    placeholder={action === "count" && batch ? String(batch.remaining) : "0"}
                    value={quantity}
                    aria-invalid={touched && quantityError ? true : undefined}
                    onChange={setQuantity}
                  />
                </FormField>

                {newBatchChosen ? (
                  <FormField
                    id="movement-purchase-price"
                    label="PURCHASE PRICE PER UNIT (₹)"
                    span={1}
                    error={touched ? purchasePriceError : null}
                  >
                    <NumberInput
                      id="movement-purchase-price"
                      autoComplete="off"
                      placeholder="At least 1"
                      value={purchasePrice}
                      aria-invalid={touched && purchasePriceError ? true : undefined}
                      onChange={setPurchasePrice}
                    />
                  </FormField>
                ) : null}
              </div>
            ) : null}

            {action ? (
              <FormField
                id="movement-note"
                label="NOTE"
                span={12}
                error={touched ? noteError : null}
              >
                <Input
                  id="movement-note"
                  autoComplete="off"
                  placeholder="What happened? e.g. Water damage in storage"
                  value={note}
                  aria-invalid={touched && noteError ? true : undefined}
                  onChange={(event) => setNote(event.target.value)}
                />
              </FormField>
            ) : null}
          </div>
        </form>
      </Sheet>

      <Modal open={confirming} onClose={() => setConfirming(false)}>
        <div style={{ width: 420, maxWidth: "100%" }}>
          <div style={{ ...textStyle("title3"), color: colors.ink }}>Record this stock change?</div>
          <p
            style={{ ...textStyle("body"), color: colors.inkMuted, margin: `${spacing[3]}px 0 0` }}
          >
            {value !== null
              ? `This changes your stock by ${formatPrice(Math.abs(value))}. Check it's right before you continue.`
              : "Check this is right before you continue."}
          </p>
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: spacing[3],
              marginTop: spacing[6],
            }}
          >
            <Button
              type="button"
              variant="secondary"
              onClick={() => setConfirming(false)}
              disabled={submitting}
            >
              Go back
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => void record()}
              disabled={submitting}
            >
              {submitting ? "Recording..." : "Yes, record it"}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
