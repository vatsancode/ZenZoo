import { priceCart, PricingError, toPaise, type PricedCart } from "@zenzoo/pricing";
import { z } from "zod";
import { hasQuantityPrecision } from "@zenzoo/pricing";

// What a till sends for one sale (apps/pos/features/sales/saleRecord.ts, version 1), and the checks
// that need nothing from the database. All money is whole paise.

export const TILL_SALE_VERSION = 1;
export const MAX_TILL_SALE_LINES = 200;
const MAX_QUANTITY = 1_000_000;
/** The largest amount a numeric(12,2) column holds, in paise. */
const MAX_PAISE = 999_999_999_999;

const uuid = z.uuid();
/** Postgres cannot store the NUL character, so a sale carrying one could never be saved. */
const text = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => !value.includes("\u0000"), "has a character that can't be stored");
const paise = z.number().int().min(0).max(MAX_PAISE);

export const tillSaleSchema = z.object({
  version: z.literal(TILL_SALE_VERSION),
  id: uuid,
  storeId: uuid,
  deviceId: uuid,
  receiptNumber: text(40),
  soldAt: z.iso.datetime(),
  cashier: z.object({ membershipId: uuid, name: text(500) }),
  customer: z.object({ id: uuid, name: text(500) }).nullable(),
  lines: z
    .array(
      z.object({
        itemId: uuid,
        variantId: uuid,
        name: text(500),
        quantity: z
          .number()
          .positive()
          .max(MAX_QUANTITY)
          .refine(hasQuantityPrecision, "has more than 3 decimal places"),
        unitPrice: paise,
        gross: paise,
        billShare: paise,
        net: paise,
        note: text(10_000),
      }),
    )
    .min(1)
    .max(MAX_TILL_SALE_LINES),
  billDiscount: z
    .object({
      type: z.enum(["amount", "percent"]),
      // At least a paisa (or 0.01%), which is the smallest the database keeps.
      value: z.number().min(0.01).max(9_999_999_999),
      amount: paise,
    })
    .nullable(),
  subtotal: paise,
  total: paise,
  payments: z
    .array(
      z.object({
        methodId: uuid,
        code: text(100),
        name: text(500),
        amount: paise,
        tendered: paise.optional(),
      }),
    )
    .max(20),
  change: paise,
});

export type TillSale = z.infer<typeof tillSaleSchema>;

/**
 * Recalculates the sale with the same code the till used, from the till's own prices and discount:
 * every figure must match to the paisa. Returns the calculation, or why the sale is refused.
 */
export function checkArithmetic(sale: TillSale): { cart: PricedCart } | { problem: string } {
  const discount = sale.billDiscount;
  if (discount?.type === "percent" && discount.value > 100) {
    return { problem: "The discount is more than 100%." };
  }

  let cart: PricedCart;
  try {
    cart = priceCart({
      lines: sale.lines.map((line) => ({ unitPrice: line.unitPrice, quantity: line.quantity })),
      billDiscount: !discount
        ? undefined
        : discount.type === "percent"
          ? { type: "percent", percent: discount.value }
          : { type: "amount", paise: toPaise(discount.value) },
    });
  } catch (error) {
    if (error instanceof PricingError) return { problem: error.message };
    throw error;
  }

  if (cart.subtotal > MAX_PAISE) return { problem: "The bill is too large to store." };
  const linesMatch = sale.lines.every((line, index) => {
    const figures = cart.lines[index]!;
    return (
      line.gross === figures.gross &&
      line.billShare === figures.billShare &&
      line.net === figures.net
    );
  });
  if (!linesMatch) return { problem: "The item totals don't add up." };
  if ((discount?.amount ?? 0) !== cart.billDiscount) {
    return { problem: "The discount doesn't add up." };
  }
  if (sale.subtotal !== cart.subtotal || sale.total !== cart.total) {
    return { problem: "The bill total doesn't add up." };
  }

  if (sale.payments.some((payment) => payment.amount <= 0)) {
    return { problem: "Every payment must be more than zero." };
  }
  const paid = sale.payments.reduce((sum, payment) => sum + payment.amount, 0);
  if (paid !== cart.total) return { problem: "The payments don't add up to the total." };
  if (sale.payments.some((p) => p.tendered !== undefined && p.tendered < p.amount)) {
    return { problem: "Cash received is less than its payment." };
  }
  const change = sale.payments.reduce(
    (sum, p) => sum + (p.tendered === undefined ? 0 : p.tendered - p.amount),
    0,
  );
  if (sale.change !== change) return { problem: "The change doesn't add up." };

  return { cart };
}
