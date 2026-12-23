"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { gstRateProblem, hsnProblem, priceCart, toPaise, toRupees } from "@zenzoo/pricing";
import { NumberInput, Switch, textStyle, useScreenSize } from "@zenzoo/ui-web";
import type { KeyboardEvent } from "react";
import { formatPrice } from "../lib/stock-display";
import FormField from "./FormField";

/** The GST part of a form as typed. A blank rate means 0. */
export interface GstValue {
  rate: string;
  included: boolean;
}

export const NO_GST: GstValue = { rate: "0", included: false };

const rateNumber = (rate: string) => (rate.trim() === "" ? 0 : Number(rate));

export function gstProblem(value: GstValue): string | null {
  return gstRateProblem(rateNumber(value.rate));
}

/** What the server is sent. Only call it once gstProblem is null. */
export function gstPayload(value: GstValue) {
  return { gstRate: rateNumber(value.rate), gstIncluded: value.included };
}

/** "Customer pays ₹105.00 · GST ₹5.00", or nothing until there is a price to work from. */
function preview(price: string, value: GstValue): string | null {
  const amount = Number(price);
  if (price.trim() === "" || !(amount >= 0) || gstProblem(value)) return null;
  // The bill's own calculation, for one of the item.
  const gst = { rate: rateNumber(value.rate), included: value.included };
  const cart = priceCart({ lines: [{ unitPrice: toPaise(amount), quantity: 1, gst }] });
  return `Customer pays ${formatPrice(toRupees(cart.total))} · GST ${formatPrice(toRupees(cart.tax))}`;
}

/**
 * GST rate, with a switch above it for how the selling price is read: on = excluding GST (added on
 * top), off = including it. Sits on a form's 12-column grid.
 */
export default function GstFields({
  idPrefix,
  span = 6,
  value,
  onChange,
  price,
  disabled,
  onKeyDown,
}: {
  idPrefix: string;
  span?: number;
  value: GstValue;
  onChange: (value: GstValue) => void;
  /** The selling price as typed, for the "customer pays" line. */
  price: string;
  disabled?: boolean;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
}) {
  const { colors, spacing } = useTheme();
  const isMobile = useScreenSize() === "mobile";
  const error = gstProblem(value);
  const hint = preview(price, value);
  const caption = { ...textStyle("caption"), color: colors.inkMuted };
  return (
    <div
      style={{
        gridColumn: isMobile ? "1 / -1" : `span ${span}`,
        display: "flex",
        flexDirection: "column",
        gap: spacing[2],
        minWidth: 0,
      }}
    >
      {/* As tall as any other field's label, so this input lines up with its neighbour. */}
      <div
        style={{
          ...caption,
          height: "1lh",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[2],
        }}
      >
        <label htmlFor={`${idPrefix}-gst`}>GST %</label>
        <span style={{ display: "flex", alignItems: "center", gap: spacing[2] }}>
          <label htmlFor={`${idPrefix}-gst-excluding`}>
            {value.included ? "Including GST" : "Excluding GST"}
          </label>
          <Switch
            id={`${idPrefix}-gst-excluding`}
            aria-label="Selling price excludes GST"
            checked={!value.included}
            disabled={disabled}
            onChange={(excluding) => onChange({ ...value, included: !excluding })}
          />
        </span>
      </div>
      <NumberInput
        id={`${idPrefix}-gst`}
        autoComplete="off"
        placeholder="0"
        value={value.rate}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        onChange={(typed) => onChange({ ...value, rate: typed })}
        onKeyDown={onKeyDown}
      />
      {error ? (
        <div role="alert" style={{ ...textStyle("footnote"), color: colors.danger }}>
          {error}
        </div>
      ) : hint ? (
        <span style={{ ...textStyle("footnote"), color: colors.inkMuted }}>{hint}</span>
      ) : null}
    </div>
  );
}

/** The product's HSN code. Optional. */
export function HsnField({
  idPrefix,
  span = 12,
  value,
  onChange,
  disabled,
  onKeyDown,
}: {
  idPrefix: string;
  span?: number;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
}) {
  const error = hsnProblem(value);
  return (
    <FormField id={`${idPrefix}-hsn`} label="HSN CODE (OPTIONAL)" span={span} error={error}>
      <NumberInput
        id={`${idPrefix}-hsn`}
        decimals={0}
        autoComplete="off"
        placeholder="e.g. 0901"
        value={value}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        onChange={onChange}
        onKeyDown={onKeyDown}
      />
    </FormField>
  );
}
