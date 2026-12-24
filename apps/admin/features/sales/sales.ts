import { paymentMethodLabel } from "../../lib/payment-options";
import { wordScore } from "./fuzzy";
import {
  parseTypedDiscount,
  priceCart,
  returnValue,
  subtractQuantity,
  returnTax,
  toPaise,
  toRupees,
  type PriceLineInput,
} from "@zenzoo/pricing";
import type { TillItem } from "../../lib/till";
import { formatPrice } from "../../lib/stock-display";
import type { Unit } from "../stocks/stocks";

export type DiscountType = "amount" | "percent";

/** Units left in one batch, and what each cost to buy. */
export interface StockBatch {
  quantity: number;
  unitCost: number;
}

/** A line in the cart as the cashier edits it: the discount stays a string while being typed. */
export interface CartLine {
  sku: string;
  /** The SKU people see - `sku` is only the unique key. */
  code?: string | null;
  productId: string;
  name: string;
  unit: Unit;
  unitPrice: number;
  quantity: number;
  /** Units on hand when the line was added; a sale can't take more than this. */
  stock: number;
  /** What one unit cost to buy. Undefined when no purchase price is recorded. */
  unitCost?: number;
  /** The batches in stock, in the order a sale draws from them. */
  batches?: StockBatch[];
  /** 0 or unset while the store's GST is off. */
  gstRate?: number;
  gstIncluded?: boolean;
  discountValue: string;
  discountType: DiscountType;
  /** A catalogue item (a service or the like), not stock: no stock limit, and nothing leaves inventory. */
  service?: boolean;
  /** Priced for each order: the price is typed at the till. */
  customPrice?: boolean;
  /** What was typed for a custom price. */
  priceValue?: string;
  /** What was typed for a weighed or measured quantity (1.25 kg), kept as typed while editing. */
  quantityValue?: string;
}

export type { Customer } from "../../lib/customers";
export { getSale, getSalesSummary, listSalesPage } from "../../lib/sales";
export type { SalesPage, SalesQuery, SalesSummary } from "../../lib/sales";
export { listCollections } from "../../lib/customers";

export interface SaleLine {
  /** The sale line's own id - what a return names. */
  id?: string;
  /** What the customer paid for the whole line (after discounts), exactly as the server has it. */
  lineTotal?: number;
  /** A key that is always unique (the variant's id) - not shown to people; see `code`. */
  sku: string;
  /** The SKU people see and scan, when the item has one. */
  code?: string | null;
  category?: string;
  productId: string;
  name: string;
  unit: Unit;
  quantity: number;
  unitPrice: number;
  /** Rupees taken off this line. */
  discount: number;
  /** What one unit cost to buy, when it was recorded. */
  unitCost?: number;
  /** What the units brought back cost, at the cost of the batches they were sold from. */
  returnedCost?: number;
  /** How many of these the customer has brought back. */
  returned?: number;
  /** A catalogue item (service) rather than stock. */
  service?: boolean;
  /** GST as sold: rate, whether it was inside the price, and the tax on the whole line. */
  gstRate?: number;
  gstIncluded?: boolean;
  tax?: number;
  /** The HSN code the line was sold under, on a GST sale. */
  hsnCode?: string;
}

export const SALE_RETURN_REASONS = [
  "Defective or damaged",
  "Wrong size or fit",
  "Not as described",
  "Changed their mind",
  "Other",
] as const;

/**
 * How the customer is made whole. The `sale_returns` tables in docs/db-design.md carry
 * no money columns and the refund mechanism is a known gap there, so it lives on the
 * return for now.
 * - money: paid back to the customer
 * - credit: kept as store credit on their account (needs a known customer)
 * - none: nothing paid back
 */
export type SaleRefundMode = "money" | "credit" | "none";

export interface SaleReturn {
  id: string;
  /** What is printed on the credit slip, e.g. RET-0001. Given once the return is completed. */
  number: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  reason: string;
  note?: string;
  items: { sku: string; name: string; unit: Unit; quantity: number; unitRefund: number }[];
  /** What the returned goods were worth to the customer: what they actually paid for them. */
  value: number;
  /** GST inside those goods, and the part of it given back with the refund. */
  goodsTax?: number;
  refundTax?: number;
  refund: {
    mode: SaleRefundMode;
    /** Paid back or credited; can be less than `value`. */
    amount: number;
    /** How the money went back, for mode "money". */
    method?: string;
    /** The account it was paid out of, for mode "money". */
    accountId?: string;
  };
}

/** One way a sale was paid: how much, by what method, into which account. */
export interface SalePayment {
  method: string;
  /** The method as people read it ("Cash"), when the server sent it. */
  methodName?: string;
  accountId: string;
  /** What this payment counts for on the bill. */
  amount: number;
  /** For cash: what the customer actually handed over, when it was more than `amount`. */
  tendered?: number;
}

export interface Sale {
  id: string;
  /** What is printed on the bill, e.g. INV-0007. */
  number: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  /** The full moment it was sold (ISO), for the printed bill. Absent on sales not yet saved. */
  soldAt?: string;
  customerId?: string;
  customerName: string;
  lines: SaleLine[];
  /** Before any discount. */
  subtotal: number;
  lineDiscounts: number;
  billDiscount: number;
  total: number;
  /** All GST on the bill; CGST and SGST are half each. */
  tax?: number;
  /** The store's GSTIN and registered name it was sold under; absent when sold without GST. */
  gstin?: string;
  gstBusinessName?: string;
  /** The store's name, for the bill's heading when it has no GST name. */
  storeName?: string;
  /** What the bill prints under the name, as it was when the sale was made. */
  address?: string;
  phone?: string;
  email?: string;
  /** Money taken now, one entry per way it was paid. Empty when store credit or credit sales covered it all. */
  payments: SalePayment[];
  /** Left unpaid and put on the customer's account, to be collected later. */
  dueAmount?: number;
  /** Store credit spent on this sale, taken off what was owed. */
  creditUsed?: number;
  /** Goods the customer brought back, oldest first. */
  returns?: SaleReturn[];
  /** Cancelled: the sale stays on record (and keeps its number) but counts for nothing. */
  voided?: boolean;
  voidReason?: string;
  /** Made on a till (the native POS) rather than in admin. */
  fromTill?: boolean;
  tillName?: string;
  /** What is on the customer's paper, when it differs from `number`. */
  printedNumber?: string;
  /** What the server noticed about a till sale that nobody has checked yet. */
  openFlags?: { id: string; kind: string; details: unknown; createdAt: string }[];
}

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * The till's money maths lives in @zenzoo/pricing (integer paise, shared with the server and the
 * native POS). These wrappers only translate the cart's rupee figures and typed discount boxes
 * to and from it, so the screens keep working in rupees.
 */
const lineInput = (line: CartLine): PriceLineInput => ({
  unitPrice: toPaise(line.unitPrice),
  quantity: line.quantity,
  discount: parseTypedDiscount(line.discountValue, line.discountType),
  gst: line.gstRate ? { rate: line.gstRate, included: line.gstIncluded ?? false } : undefined,
});

export function lineGross(line: CartLine): number {
  return toRupees(priceCart({ lines: [lineInput(line)] }).subtotal);
}

/** Rupees taken off this line by its own discount box (not its share of the bill discount). */
export function lineDiscount(line: CartLine): number {
  return toRupees(priceCart({ lines: [lineInput(line)] }).lineDiscounts);
}

/** The line at its shelf price, after its own discount: GST added on top is on the bill. */
export function lineNet(line: CartLine): number {
  return toRupees(priceCart({ lines: [lineInput(line)] }).lines[0]!.net);
}

/**
 * "GST 5% · ₹250 added" for each line, or null for a line without GST. Pass the bill discount when
 * it is already known: each line's share of it lowers that line's GST.
 */
export function lineGstLabels(
  lines: CartLine[],
  billTyped = "",
  billType: DiscountType = "amount",
): (string | null)[] {
  const cart = priceCart({
    lines: lines.map(lineInput),
    billDiscount: parseTypedDiscount(billTyped, billType),
  });
  return lines.map((line, index) => {
    if (!line.gstRate) return null;
    const amount = formatPrice(toRupees(cart.lines[index]!.tax));
    return `GST ${line.gstRate}% · ${amount} ${line.gstIncluded ? "included" : "added"}`;
  });
}

/** The bill discount comes off what is left after each line's own discount. */
export function cartTotals(lines: CartLine[], billTyped: string, billType: DiscountType) {
  const cart = priceCart({
    lines: lines.map(lineInput),
    billDiscount: parseTypedDiscount(billTyped, billType),
  });
  const added = cart.lines.reduce((sum, line) => sum + line.payable - line.net, 0);
  return {
    subtotal: toRupees(cart.subtotal),
    lineDiscounts: toRupees(cart.lineDiscounts),
    billDiscount: toRupees(cart.billDiscount),
    /** All the GST, then the part added on top of the prices and the part already in them. */
    tax: toRupees(cart.tax),
    addedTax: toRupees(added),
    includedTax: toRupees(cart.tax - added),
    total: toRupees(cart.total),
  };
}

export interface Profit {
  /** What was taken for it. */
  revenue: number;
  /** What it cost to buy. */
  cost: number;
  profit: number;
  /** Profit as a share of revenue, in percent. */
  margin: number;
  /** False when some item has no purchase price, so the profit is overstated. */
  known: boolean;
}

function makeProfit(revenue: number, cost: number, known: boolean): Profit {
  const profit = round(revenue - cost);
  return {
    revenue: round(revenue),
    cost: round(cost),
    profit,
    margin: revenue > 0 ? round((profit / revenue) * 100) : 0,
    known,
  };
}

/**
 * What a cart line's units will cost, drawn batch by batch the way the sale takes them, so the
 * preview agrees with the saved sale. Units past what is in stock count at the last batch's cost.
 */
export function cartLineCost(line: CartLine): number {
  let left = line.quantity;
  let cost = 0;
  let unitCost = line.unitCost ?? 0;
  for (const batch of line.batches ?? []) {
    if (left <= 0) break;
    const taken = Math.min(batch.quantity, left);
    unitCost = batch.unitCost;
    cost += round(taken * unitCost);
    left = subtractQuantity(left, taken);
  }
  return round(cost + left * unitCost);
}

/** Profit on one line, after that line's own discount. */
export function lineProfit(line: CartLine): Profit {
  // GST collected belongs to the government, not the shop.
  const priced = priceCart({ lines: [lineInput(line)] }).lines[0]!;
  return makeProfit(toRupees(priced.taxable), cartLineCost(line), line.unitCost !== undefined);
}

/** Profit on the whole sale, after every discount including the one on the bill. */
export function saleProfit(lines: CartLine[], billTyped: string, billType: DiscountType): Profit {
  const { total, tax } = cartTotals(lines, billTyped, billType);
  const cost = lines.reduce((sum, line) => sum + cartLineCost(line), 0);
  return makeProfit(
    total - tax,
    cost,
    lines.every((line) => line.unitCost !== undefined),
  );
}

/** One thing that can be sold: a simple product, or one variant of a product. */
export interface SellableUnit {
  sku: string;
  /** The SKU shown and scanned, when the item has one - `sku` above is only a unique key. */
  code?: string | null;
  productId: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  unit: Unit;
  unitCost?: number;
  batches?: StockBatch[];
  gstRate: number;
  gstIncluded: boolean;
  /** A catalogue item (a service or the like), not stock. */
  service?: boolean;
  /** Priced for each order, so `price` is 0 until it is typed at the till. */
  customPrice?: boolean;
}

/**
 * The till's item list, from the real catalogue: one unit per variant. `sku` is the
 * variant id - unique, so it keys the cart even when a variant has no SKU of its own;
 * `code` is the SKU people actually see and scan.
 */
export function tillUnits(items: TillItem[]): SellableUnit[] {
  return items.map((item) => {
    const service = item.kind === "made_to_order";
    return {
      sku: item.variantId,
      code: item.sku,
      productId: item.sellableId,
      name: item.name,
      category: item.categoryName,
      price: item.customPrice ? 0 : Number(item.price),
      // Made-to-order items aren't counted, so they never run out.
      stock: item.onHand ?? Number.POSITIVE_INFINITY,
      unit: item.unit,
      // No goods were bought for a made-to-order item, so the whole price is profit.
      unitCost: service ? 0 : item.nextUnitCost === null ? undefined : Number(item.nextUnitCost),
      batches: item.batches.map((batch) => ({
        quantity: batch.quantity,
        unitCost: Number(batch.unitCost),
      })),
      service,
      customPrice: item.customPrice,
      gstRate: Number(item.gstRate),
      gstIncluded: item.gstIncluded,
    };
  });
}

/**
 * Every word typed must match the name or category (typos allowed) or be exactly the
 * SKU/barcode (no typos there). Best matches first: an exact SKU, then names that start
 * with what was typed, then looser and misspelt ones.
 */
export function searchUnits(units: SellableUnit[], query: string): SellableUnit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const ranked: { unit: SellableUnit; score: number }[] = [];
  for (const unit of units) {
    const code = unit.code?.toLowerCase() ?? "";
    let score = 0;
    for (const word of words) {
      const wordBest =
        code !== "" && code === word
          ? 2
          : Math.max(wordScore(word, unit.name), wordScore(word, unit.category) * 0.8);
      if (wordBest === 0) {
        score = 0;
        break;
      }
      score += wordBest;
    }
    if (score > 0) ranked.push({ unit, score });
  }
  // Array.sort is stable, so equal scores keep the catalogue's order.
  return ranked.sort((a, b) => b.score - a.score).map((entry) => entry.unit);
}

/** What a sale line brought in, after its own discount. */
export function saleLineNet(line: SaleLine): number {
  return round(line.quantity * line.unitPrice - line.discount);
}

/** Profit on a recorded sale: what was kept after refunds, less what the goods that stayed sold cost. */
export function saleProfitOf(sale: Sale): Profit {
  // A cancelled sale never happened: no revenue and no cost.
  if (sale.voided) return makeProfit(0, 0, true);
  const cost = sale.lines.reduce(
    (sum, line) => sum + (line.unitCost ?? 0) * line.quantity - (line.returnedCost ?? 0),
    0,
  );
  return makeProfit(
    sale.total - saleRefundTotal(sale) - saleTaxKept(sale),
    cost,
    sale.lines.every((line) => line.unitCost !== undefined),
  );
}

/** Rupees taken off, across the lines and the bill. */
export function saleDiscountTotal(sale: Sale): number {
  return round(sale.lineDiscounts + sale.billDiscount);
}

/** What each unit of a line is worth to the customer: its price after its own discount and its share of the bill discount. */
export function unitRefundOf(sale: Sale, line: SaleLine): number {
  if (line.quantity <= 0) return 0;
  const afterLines = sale.subtotal - sale.lineDiscounts;
  const billFactor = afterLines > 0 ? (afterLines - sale.billDiscount) / afterLines : 1;
  return round((saleLineNet(line) / line.quantity) * billFactor);
}

/**
 * Units of a line still with the customer, so still returnable. A made-to-order item (a service)
 * has no stock to put back, so it is never returnable - cancel the sale instead.
 */
export function returnableOf(line: SaleLine): number {
  if (line.service) return 0;
  return Math.max(subtractQuantity(line.quantity, line.returned ?? 0), 0);
}

export function canReturnSale(sale: Sale): boolean {
  return !sale.voided && sale.lines.some((line) => returnableOf(line) > 0);
}

/**
 * What coming back is worth: `quantity` more units of a line, given what has already been
 * returned - the same shared maths the server uses, so the figure shown is the figure paid.
 */
export function returnValueOf(line: SaleLine, quantity: number): number {
  const total = line.lineTotal ?? saleLineNet(line);
  return toRupees(returnValue(toPaise(total), line.quantity, line.returned ?? 0, quantity));
}

/** GST collected on a sale and not given back: owed to the government, so never profit. */
export function saleTaxKept(sale: Sale): number {
  const back = (sale.returns ?? []).reduce((sum, ret) => sum + (ret.refundTax ?? 0), 0);
  return round((sale.tax ?? 0) - back);
}

/** "GST 5% · ₹250 added" for a saved line with GST; null without. */
export function savedLineGstLabel(line: SaleLine): string | null {
  if (!line.tax || !line.gstRate) return null;
  return `GST ${line.gstRate}% · ${formatPrice(line.tax)} ${line.gstIncluded ? "included" : "added"}`;
}

/** GST inside `quantity` more units of a line coming back (before any part refund). */
export function returnTaxOf(line: SaleLine, quantity: number): number {
  if (!line.tax) return 0;
  return toRupees(returnTax(toPaise(line.tax), line.quantity, line.returned ?? 0, quantity));
}

/** Money and credit given back for this sale. */
export function saleRefundTotal(sale: Sale): number {
  return round((sale.returns ?? []).reduce((sum, ret) => sum + ret.refund.amount, 0));
}

export type SaleStatus = "completed" | "partly_returned" | "returned" | "voided";

export const SALE_STATUS_LABEL: Record<SaleStatus, string> = {
  completed: "Completed",
  partly_returned: "Partly returned",
  returned: "Returned",
  voided: "Cancelled",
};

export function saleStatus(sale: Sale): SaleStatus {
  if (sale.voided) return "voided";
  const returned = sale.lines.reduce((sum, line) => sum + (line.returned ?? 0), 0);
  if (returned === 0) return "completed";
  return canReturnSale(sale) ? "partly_returned" : "returned";
}

// ------------------------------------------------------------------ dues

/** Money a customer paid towards what they owe on account. */
export interface DueCollection {
  id: string;
  customerId: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  amount: number;
  method: string;
  /** The account the money went into. */
  accountId: string;
  note?: string;
}

export interface DueEntry {
  date: string;
  kind: "credit_sale" | "payment";
  reference: string;
  detail: string;
  /** Signed: positive when the customer owes more, negative when they pay some back. */
  amount: number;
}

/** What a customer owes: every sale left on account, less every payment they have made since. Newest first. */
export function dueEntries(owed: DueEntry[], customerCollections: DueCollection[]): DueEntry[] {
  const paid: DueEntry[] = customerCollections.map((collection) => ({
    date: collection.date,
    kind: "payment" as const,
    reference: collection.id,
    detail: collection.note ?? "Payment received",
    amount: -collection.amount,
  }));
  return [...owed, ...paid].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function dueBalance(entries: DueEntry[]): number {
  return round(entries.reduce((sum, entry) => sum + entry.amount, 0));
}

/** Money taken now across every way a sale was paid. */
export function paidNow(sale: Sale): number {
  return round(sale.payments.reduce((sum, payment) => sum + payment.amount, 0));
}

/** The method codes a sale used, store credit and paying later included. */
export function saleMethods(sale: Sale): string[] {
  return [
    ...sale.payments.map((payment) => payment.method),
    ...((sale.creditUsed ?? 0) > 0 ? ["STORE_CREDIT"] : []),
    ...((sale.dueAmount ?? 0) > 0 ? ["ON_ACCOUNT"] : []),
  ];
}

/** However the sale was paid, in words: "UPI + Cash", "Store credit", "Cash + On account". */
export function salePaymentLabel(sale: Sale): string {
  const methods = Array.from(new Set(saleMethods(sale)));
  return methods.length === 0 ? "-" : methods.map(paymentMethodLabel).join(" + ");
}
