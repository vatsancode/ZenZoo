import { UserFacingError } from "../../shared/errors";
import {
  gstBillAddress,
  priceCart,
  storeAddressText,
  type LineGst,
  PricingError,
  toPaise,
  toRupees,
  type Discount,
  type Paise,
  type PricedCart,
  quantityIssue,
} from "@zenzoo/pricing";
import type { CapabilityActor } from "@zenzoo/types";
import type { TenantTx } from "../../shared/tenantContext";
import { DETAILS_SELECT, detailsFromRow } from "../stores/storeDetails";

/**
 * A discount as the till sends it: `value` is rupees for "amount", a percentage for "percent" -
 * exactly what the cashier typed, so the sale can remember how it was given.
 */
export interface DiscountInput {
  type: "amount" | "percent";
  value: number | string;
}

export interface SaleLineInput {
  variantId: string;
  quantity: number;
  discount?: DiscountInput;
  /** Rupees - only used for a custom-priced item; ignored for everything else, whose price is the server's. */
  customPrice?: number | string;
}

export interface SalePricingInput {
  storeId: string;
  lines: SaleLineInput[];
  billDiscount?: DiscountInput;
}

export interface ResolvedLine {
  variantId: string;
  sellableId: string;
  kind: "product" | "made_to_order";
  productName: string;
  variantName: string;
  sku: string | null;
  quantity: number;
  unitPrice: Paise;
  discount: Discount | undefined;
  /** Set only while the store's GST is on. */
  gst: LineGst | undefined;
  hsnCode: string | null;
  /** The discount exactly as typed, kept on the sale. */
  typedDiscount: { type: "amount" | "percent"; value: number } | undefined;
}

export interface PricedSale {
  /** The store's GST details for the bill, or null when its GST is off. */
  storeGst: { gstin: string; businessName: string } | null;
  /**
   * What the bill prints under the store's name, kept on the sale as it is today. The address is
   * the GST address on a GST sale, the store's own otherwise; empty parts are null.
   */
  contact: { address: string | null; phone: string | null; email: string | null };
  lines: ResolvedLine[];
  cart: PricedCart;
  billDiscount: Discount | undefined;
  typedBillDiscount: { type: "amount" | "percent"; value: number } | undefined;
}

/** Paise as the "171.00" string the rest of the API uses for money. */
export const money = (paise: Paise): string => toRupees(paise).toFixed(2);

const MAX_LINES = 200;
const MAX_QUANTITY = 1_000_000;

/** What was typed into a discount box, as a number. Blank or zero means no discount. */
function readDiscount(
  input: DiscountInput | undefined,
  what: string,
): { discount: Discount; typed: { type: "amount" | "percent"; value: number } } | undefined {
  if (!input) return undefined;
  if (input.type !== "amount" && input.type !== "percent") {
    throw new UserFacingError(`The ${what} discount must be an amount or a percentage.`);
  }
  const value = Number(input.value);
  if (!Number.isFinite(value) || value < 0)
    throw new UserFacingError(`The ${what} discount isn't a valid number.`);
  if (value === 0) return undefined;
  if (input.type === "percent") {
    if (value > 100) throw new UserFacingError(`The ${what} discount can't be more than 100%.`);
    return { discount: { type: "percent", percent: value }, typed: { type: "percent", value } };
  }
  return {
    discount: { type: "amount", paise: toPaise(value) },
    typed: { type: "amount", value: Number(value.toFixed(2)) },
  };
}

/**
 * Works out a sale's real figures: every price comes from the database, never from the caller
 * (a custom-priced item is the one exception - its price is typed at the till by design). Shared
 * by previewSale and createSale so "what the till is shown" and "what gets saved" are the same
 * calculation, line for line.
 */
export async function priceSale(
  tx: TenantTx,
  actor: CapabilityActor,
  input: SalePricingInput,
): Promise<PricedSale> {
  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw new UserFacingError("Add an item to the sale first.");
  }
  if (input.lines.length > MAX_LINES)
    throw new UserFacingError(`A sale can have at most ${MAX_LINES} lines.`);

  const store = await tx.stores.findFirstOrThrow({
    where: { id: input.storeId, tenant_id: actor.tenantId },
    select: {
      gst_enabled: true,
      gstin: true,
      gst_business_name: true,
      gst_address: true,
      gst_address_same: true,
      ...DETAILS_SELECT,
    },
  });
  // The database only lets GST be on with all three details filled in.
  const storeGst = store.gst_enabled
    ? { gstin: store.gstin!, businessName: store.gst_business_name! }
    : null;
  // A GST sale prints the GST address: the store's own as it is today while "same as store
  // address" is on, otherwise the typed one. The saved GST address is the fallback for a store
  // whose own address has gone missing. Any other sale prints the store's address.
  const details = detailsFromRow(store);
  const address = store.gst_enabled
    ? gstBillAddress(
        {
          enabled: true,
          gstin: store.gstin!,
          businessName: store.gst_business_name!,
          address: store.gst_address!,
          addressSame: store.gst_address_same,
        },
        details,
      ) || store.gst_address!
    : storeAddressText(details);
  const contact = {
    address: address || null,
    phone: details.phone || null,
    email: details.email || null,
  };

  const variantIds = [...new Set(input.lines.map((line) => line.variantId))];
  const variants = await tx.variants.findMany({
    where: { id: { in: variantIds }, tenant_id: actor.tenantId, store_id: input.storeId },
    select: {
      id: true,
      name: true,
      sku: true,
      base_price: true,
      gst_rate: true,
      gst_included: true,
      status: true,
      sellables: {
        select: {
          id: true,
          name: true,
          kind: true,
          status: true,
          is_sellable: true,
          pricing_mode: true,
          hsn_code: true,
          variants: { where: { status: "active" }, select: { id: true } },
        },
      },
      units: { select: { code: true, allow_decimals: true } },
    },
  });
  const byId = new Map(variants.map((variant) => [variant.id, variant]));

  const lines = input.lines.map((line): ResolvedLine => {
    const variant = byId.get(line.variantId);
    if (!variant) throw new UserFacingError("One of the items doesn't exist in this store.");
    const sellable = variant.sellables;
    const label =
      sellable.variants.length > 1 ? `${sellable.name} - ${variant.name}` : sellable.name;

    // The catalogue is what the till may sell: sellable, and neither the item nor the variant switched off.
    if (!sellable.is_sellable || sellable.status !== "active" || variant.status !== "active") {
      throw new UserFacingError(`${label} isn't available to sell.`);
    }
    const quantityProblem = quantityIssue(line.quantity, variant.units.allow_decimals, {
      unit: variant.units.code,
    });
    if (quantityProblem) throw new UserFacingError(`${label}: ${quantityProblem}`);
    if (line.quantity > MAX_QUANTITY)
      throw new UserFacingError(`That is too many of ${label} for one sale.`);

    let unitPrice: Paise;
    if (sellable.pricing_mode === "custom") {
      const typed = Number(line.customPrice);
      if (line.customPrice === undefined || !Number.isFinite(typed) || typed <= 0) {
        throw new UserFacingError(`Enter the price for ${label}.`);
      }
      unitPrice = toPaise(typed);
    } else {
      unitPrice = toPaise(variant.base_price.toString());
    }

    const read = readDiscount(line.discount, label);
    return {
      variantId: variant.id,
      sellableId: sellable.id,
      kind: sellable.kind === "made_to_order" ? "made_to_order" : "product",
      productName: sellable.name,
      variantName: variant.name,
      sku: variant.sku,
      quantity: line.quantity,
      unitPrice,
      gst: storeGst
        ? { rate: Number(variant.gst_rate.toString()), included: variant.gst_included }
        : undefined,
      hsnCode: storeGst ? sellable.hsn_code : null,
      discount: read?.discount,
      typedDiscount: read?.typed,
    };
  });

  const bill = readDiscount(input.billDiscount, "bill");
  let cart: PricedCart;
  try {
    cart = priceCart({
      lines: lines.map((line) => ({
        unitPrice: line.unitPrice,
        quantity: line.quantity,
        discount: line.discount,
        gst: line.gst,
      })),
      billDiscount: bill?.discount,
    });
  } catch (error) {
    if (error instanceof PricingError) throw new UserFacingError(error.message);
    throw error;
  }

  return {
    storeGst,
    contact,
    lines,
    cart,
    billDiscount: bill?.discount,
    typedBillDiscount: bill?.typed,
  };
}
