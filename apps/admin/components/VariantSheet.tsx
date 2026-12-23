"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, Input, NumberInput, Sheet, Textarea } from "@zenzoo/ui-web";
import { useEffect, useState, type KeyboardEvent } from "react";
import {
  priceProblem,
  quantityProblem,
  toPrice,
  unitCostProblem,
} from "../features/stocks/stock-validation";
import type { Variant, VariantInput } from "../features/stocks/stocks";
import FormField from "./FormField";
import GstFields, { NO_GST, gstPayload, gstProblem } from "./GstFields";
import { DESCRIPTION_MAX } from "../lib/realProducts";
import { useSingleFlight } from "../lib/useSingleFlight";

interface VariantSheetProps {
  open: boolean;
  /** The variant being edited, or null to add a new one. */
  variant: Variant | null;
  /** Names of the product's other variants, so a name can't be used twice. */
  existingNames: string[];
  /** Lets a new variant start with no stock, e.g. when it's added from a purchase. */
  allowZeroStock?: boolean;
  onClose: () => void;
  /** Returns the SKU that clashed and why, or null on success. May be async. */
  onSubmit: (
    input: VariantInput,
  ) => { sku: string; error: string } | null | Promise<{ sku: string; error: string } | null>;
}

// Enter moves to the next field, or saves from the last one.
const ORDER = [
  "variant-name",
  "variant-sku",
  "variant-price",
  "variant-gst",
  "variant-purchase-price",
  "variant-quantity",
];

function focusField(id: string) {
  document.getElementById(id)?.focus();
}

export default function VariantSheet({
  open,
  variant,
  existingNames,
  allowZeroStock = false,
  onClose,
  onSubmit,
}: VariantSheetProps) {
  const isEditing = variant !== null;
  const { spacing } = useTheme();

  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [gst, setGst] = useState(NO_GST);
  const [description, setDescription] = useState("");
  const [skuError, setSkuError] = useState<{ sku: string; message: string } | null>(null);
  const [touched, setTouched] = useState(false);
  const { busy: submitting, run: runSave } = useSingleFlight();

  useEffect(() => {
    if (!open) {
      setName("");
      setSku("");
      setQuantity("");
      setPrice("");
      setPurchasePrice("");
      setGst(NO_GST);
      setDescription("");
      setSkuError(null);
      setTouched(false);
    } else if (variant) {
      setName(variant.name);
      setSku(variant.sku);
      setQuantity(String(variant.quantity));
      setPrice(variant.price ? String(variant.price) : "");
      setGst({ rate: String(variant.gstRate ?? 0), included: variant.gstIncluded ?? false });
      setDescription(variant.description ?? "");
    }
  }, [open, variant]);

  const nameTaken = existingNames.some(
    (existing) => existing.trim().toLowerCase() === name.trim().toLowerCase(),
  );
  const nameError =
    name.trim() === ""
      ? "Name this variant."
      : nameTaken
        ? "This product already has a variant with this name."
        : null;
  // Quantity isn't asked for when editing - stock only ever changes through
  // a real movement (see Record movement), never a bare field edit. Unit
  // no longer matters for validation here either - every variant under a
  // product shares the product's own unit, chosen elsewhere.
  const quantityError = isEditing ? null : quantityProblem(quantity, "", allowZeroStock);
  const priceError = priceProblem(price);
  // Purchase price is only asked for when adding, and only matters once there is opening stock.
  const purchasePriceError =
    isEditing || quantity.trim() === "" || Number(quantity) === 0
      ? null
      : unitCostProblem(purchasePrice);
  const skuMessage =
    skuError && skuError.sku.toLowerCase() === sku.trim().toLowerCase() ? skuError.message : null;

  const valid =
    !nameError && !quantityError && !priceError && !purchasePriceError && !gstProblem(gst);

  function submit() {
    return runSave(async () => {
      setTouched(true);
      if (!valid) return;
      const clash = await onSubmit({
        name,
        sku,
        quantity: Number(quantity),
        // Unit is inherited from the product, not picked here - see createVariant/setProductUnit.
        unit: variant?.unit ?? "",
        price: toPrice(price),
        ...gstPayload(gst),
        description: description.trim(),
        purchasePrice: variant ? variant.purchasePrice : toPrice(purchasePrice),
      });
      if (clash) {
        setSkuError({ sku: clash.sku, message: clash.error });
        focusField("variant-sku");
      }
    });
  }

  const order = isEditing
    ? ORDER.filter((id) => id !== "variant-purchase-price" && id !== "variant-quantity")
    : ORDER;
  function enterFrom(id: string) {
    return (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      const next = order[order.indexOf(id) + 1];
      if (next) focusField(next);
      else submit();
    };
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={isEditing ? "Edit variant" : "Add new variant"}
      width={560}
      footer={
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
            form="variant-form"
            variant="primary"
            disabled={submitting}
            style={{ flex: 2 }}
          >
            {submitting ? "Saving..." : isEditing ? "Save changes" : "Add variant"}
          </Button>
        </div>
      }
    >
      <form
        id="variant-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(12, minmax(0, 1fr))",
            columnGap: spacing[3],
            rowGap: spacing[6],
            alignItems: "start",
          }}
        >
          <FormField
            id="variant-name"
            label="VARIANT NAME"
            span={6}
            error={touched ? nameError : null}
          >
            <Input
              id="variant-name"
              autoFocus
              autoComplete="off"
              placeholder="e.g. Large"
              value={name}
              aria-invalid={touched && nameError ? true : undefined}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={enterFrom("variant-name")}
            />
          </FormField>
          <FormField id="variant-sku" label="SKU (OPTIONAL)" span={6} error={skuMessage}>
            <Input
              id="variant-sku"
              autoComplete="off"
              placeholder="Auto-generated if blank"
              value={sku}
              aria-invalid={skuMessage ? true : undefined}
              onChange={(event) => {
                setSku(event.target.value);
                setSkuError(null);
              }}
              onKeyDown={enterFrom("variant-sku")}
            />
          </FormField>

          <FormField
            id="variant-price"
            label="SELLING PRICE (₹)"
            span={isEditing ? 12 : 6}
            error={priceError}
          >
            <NumberInput
              id="variant-price"
              autoComplete="off"
              placeholder="0.00"
              value={price}
              aria-invalid={priceError ? true : undefined}
              onChange={setPrice}
              onKeyDown={enterFrom("variant-price")}
            />
          </FormField>
          {isEditing ? null : (
            <FormField
              id="variant-purchase-price"
              label="PURCHASE PRICE (₹)"
              span={6}
              error={purchasePriceError}
            >
              <NumberInput
                id="variant-purchase-price"
                autoComplete="off"
                placeholder="0.00"
                value={purchasePrice}
                aria-invalid={purchasePriceError ? true : undefined}
                onChange={setPurchasePrice}
                onKeyDown={enterFrom("variant-purchase-price")}
              />
            </FormField>
          )}

          <GstFields
            idPrefix="variant"
            span={12}
            value={gst}
            onChange={setGst}
            price={price}
            onKeyDown={enterFrom("variant-gst")}
          />

          <FormField id="variant-description" label="DESCRIPTION (OPTIONAL)" span={12}>
            <Textarea
              id="variant-description"
              maxLength={DESCRIPTION_MAX}
              placeholder="Anything staff should know about this variant"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </FormField>

          {isEditing ? null : (
            <FormField
              id="variant-quantity"
              label="AVAILABLE QUANTITY"
              span={12}
              error={touched ? quantityError : null}
            >
              <NumberInput
                id="variant-quantity"
                decimals={3}
                autoComplete="off"
                placeholder="0"
                value={quantity}
                aria-invalid={touched && quantityError ? true : undefined}
                onChange={setQuantity}
                onKeyDown={enterFrom("variant-quantity")}
              />
            </FormField>
          )}
        </div>
      </form>
    </Sheet>
  );
}
