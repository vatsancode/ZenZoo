import { gstRateProblem } from "./gst";
import { hasQuantityPrecision, toThousandths } from "./quantity";
/** Whole paise - 1/100 of a rupee. Every money amount in this package is an integer number of these. */
export type Paise = number;

/** A discount as it was chosen, not as a rupee figure - the figure depends on what it is taken off. */
export type Discount = { type: "amount"; paise: Paise } | { type: "percent"; percent: number };

export interface PriceLineInput {
  /** What one unit costs, before any discount. */
  unitPrice: Paise;
  quantity: number;
  /** Taken off this line on its own. */
  discount?: Discount;
  /** Left out, the line carries no GST. */
  gst?: LineGst;
}

export interface LineGst {
  /** Percent, 0 to 100 with up to two decimals. */
  rate: number;
  /** The unit price already includes the GST. Otherwise it is added on top. */
  included: boolean;
}

export interface PriceCartInput {
  lines: PriceLineInput[];
  /** Taken off what is left after each line's own discount, then spread across the lines. */
  billDiscount?: Discount;
}

export interface PricedLine {
  /** quantity x unit price, before any discount. */
  gross: Paise;
  /** This line's own discount. */
  lineDiscount: Paise;
  /** This line's share of the bill discount. */
  billShare: Paise;
  /** lineDiscount + billShare - the figure the database stores as the line's discount_amount. */
  discount: Paise;
  /** gross - discount, still at the shelf price: without GST that is added on top. */
  net: Paise;
  /** The line's GST - always even, so CGST and SGST are each exactly half. */
  tax: Paise;
  /** The amount the GST is charged on: payable - tax. */
  taxable: Paise;
  /** What the customer pays for the line: net, plus the GST when it is added on top. */
  payable: Paise;
}

export interface PricedCart {
  lines: PricedLine[];
  subtotal: Paise;
  /** Sum of the lines' own discounts. */
  lineDiscounts: Paise;
  /** The bill discount actually taken - never more than was left to take it from. */
  billDiscount: Paise;
  /** GST in the whole bill, whether it was added on top or already in the prices. */
  tax: Paise;
  cgst: Paise;
  sgst: Paise;
  /** What the customer pays. */
  total: Paise;
}

/** Thrown for input no honest till or server should ever send (negative or fractional paise, NaN...). */
export class PricingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PricingError";
  }
}

/**
 * Rupees to paise, half-up. toFixed first so float noise (1.005 * 100 = 100.4999...)
 * can't tip a rounding the wrong way.
 */
export function toPaise(rupees: number | string): Paise {
  const value = Number(rupees);
  if (!Number.isFinite(value)) throw new PricingError(`Not an amount: ${String(rupees)}`);
  return Math.round(Number((value * 100).toFixed(6)));
}

export function toRupees(paise: Paise): number {
  return paise / 100;
}

/**
 * Reads what a person typed into a discount box (a rupee amount or a percentage).
 * Blank, zero, negative or unreadable means no discount; a percentage is capped at 100.
 */
export function parseTypedDiscount(
  typed: string,
  type: "amount" | "percent",
): Discount | undefined {
  const value = typed.trim() === "" ? 0 : Number(typed);
  if (!Number.isFinite(value) || value <= 0) return undefined;
  return type === "percent"
    ? { type: "percent", percent: Math.min(value, 100) }
    : // Capped, not refused: a huge number simply takes the whole bill instead of throwing.
      { type: "amount", paise: Math.min(toPaise(value), Number.MAX_SAFE_INTEGER) };
}

function assertPaise(value: number, what: string) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new PricingError(`${what} must be a whole number of paise, 0 or more (got ${value}).`);
  }
}

/** Paise off `base` for a discount - never below 0, never above `base`. */
function discountOf(base: Paise, discount: Discount | undefined): Paise {
  if (!discount || base <= 0) return 0;
  let raw: Paise;
  if (discount.type === "percent") {
    if (!Number.isFinite(discount.percent))
      throw new PricingError("The discount percentage isn't a number.");
    // Basis points (1/100 of a percent), so 12.5% is exact. BigInt: base x basis points can pass 2^53.
    const basisPoints = BigInt(Math.round(Math.min(Math.max(discount.percent, 0), 100) * 100));
    raw = Number((BigInt(base) * basisPoints + BigInt(5000)) / BigInt(10000));
  } else {
    assertPaise(discount.paise, "A discount amount");
    raw = discount.paise;
  }
  return Math.min(raw, base);
}

/**
 * The GST on a line, worked out per line after its discounts. CGST (half the rate) is rounded
 * half-up to the paisa and SGST is the same amount.
 */
function gstOf(amount: Paise, gst: LineGst | undefined): Paise {
  if (!gst) return 0;
  const problem = gstRateProblem(gst.rate);
  if (problem) throw new PricingError(problem);
  const rate = BigInt(Math.round(gst.rate * 100));
  // half = amount x rate / (2 x 100%), or / (2 x (100% + rate)) when the price already holds it.
  const x = BigInt(amount) * rate;
  const y = BigInt(2) * (BigInt(10000) + (gst.included ? rate : BigInt(0)));
  return Number((BigInt(2) * x + y) / (BigInt(2) * y)) * 2;
}

/**
 * Spreads `total` over `weights` in proportion, in whole paise that add up to exactly `total`
 * (largest-remainder: the leftover paise go to the biggest fractional parts, earliest line first).
 */
function allocate(total: Paise, weights: Paise[]): Paise[] {
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0 || weightSum <= 0) return weights.map(() => 0);

  const bigTotal = BigInt(total);
  const bigSum = BigInt(weightSum);
  const parts = weights.map((weight, index) => {
    const product = bigTotal * BigInt(weight);
    return { index, share: product / bigSum, remainder: product % bigSum };
  });

  let leftover = total - parts.reduce((sum, part) => sum + Number(part.share), 0);
  const byRemainder = [...parts].sort((a, b) =>
    a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
  );
  const shares = parts.map((part) => Number(part.share));
  for (const part of byRemainder) {
    if (leftover <= 0) break;
    // A line with nothing to take a discount from (weight 0) never gets a share.
    if (weights[part.index] === 0) continue;
    shares[part.index] = (shares[part.index] ?? 0) + 1;
    leftover -= 1;
  }
  return shares;
}

export function priceCart(input: PriceCartInput): PricedCart {
  const firstPass = input.lines.map((line) => {
    assertPaise(line.unitPrice, "A unit price");
    if (!Number.isFinite(line.quantity) || line.quantity < 0) {
      throw new PricingError(`A quantity must be 0 or more (got ${line.quantity}).`);
    }
    // In whole thousandths, so 1.25 kg rounds to the paisa exactly as the database does.
    const gross = Math.round((toThousandths(line.quantity) * line.unitPrice) / 1000);
    const lineDiscount = discountOf(gross, line.discount);
    return { gross, lineDiscount, afterLine: gross - lineDiscount };
  });

  const subtotal = firstPass.reduce((sum, line) => sum + line.gross, 0);
  const lineDiscounts = firstPass.reduce((sum, line) => sum + line.lineDiscount, 0);
  const afterLines = subtotal - lineDiscounts;
  const billDiscount = discountOf(afterLines, input.billDiscount);
  const shares = allocate(
    billDiscount,
    firstPass.map((line) => line.afterLine),
  );

  const lines = firstPass.map((line, index): PricedLine => {
    const billShare = shares[index] ?? 0;
    const discount = line.lineDiscount + billShare;
    const net = line.gross - discount;
    const gst = input.lines[index]!.gst;
    const tax = gstOf(net, gst);
    const payable = gst && !gst.included ? net + tax : net;
    return {
      gross: line.gross,
      lineDiscount: line.lineDiscount,
      billShare,
      discount,
      net,
      tax,
      taxable: payable - tax,
      payable,
    };
  });
  const tax = lines.reduce((sum, line) => sum + line.tax, 0);

  return {
    lines,
    subtotal,
    lineDiscounts,
    billDiscount,
    tax,
    cgst: tax / 2,
    sgst: tax / 2,
    total: lines.reduce((sum, line) => sum + line.payable, 0),
  };
}

/**
 * What `returning` units of a sale line are worth to the customer: their share of what they
 * actually paid for the line (`lineTotal` - after the line's own discount and its share of the bill
 * discount). Rounded half-up *cumulatively*, so a line returned in several goes always adds up to
 * exactly its total - never a paisa over (which a per-unit rounding can do: 3 units at 100/3).
 */
export function returnValue(
  lineTotal: Paise,
  lineQuantity: number,
  alreadyReturned: number,
  returning: number,
): Paise {
  assertPaise(lineTotal, "A line total");
  for (const [value, what] of [
    [lineQuantity, "The line quantity"],
    [alreadyReturned, "The quantity already returned"],
    [returning, "The quantity returning"],
  ] as const) {
    if (!hasQuantityPrecision(value) || value < 0) {
      throw new PricingError(`${what} must be 0 or more, to 3 decimal places (got ${value}).`);
    }
  }
  // Worked in whole thousandths: shares of 1.5 kg are the same as shares of 1500 g.
  const line = toThousandths(lineQuantity);
  const before = toThousandths(alreadyReturned);
  const now = toThousandths(returning);
  if (line === 0 || now === 0) return 0;
  if (before + now > line) {
    throw new PricingError("That is more than was sold on the line.");
  }
  // x / y rounded half-up = floor((2x + y) / 2y), exactly, in BigInt (lineTotal x quantity can pass 2^53).
  const upTo = (units: number): bigint => {
    const x = BigInt(lineTotal) * BigInt(units);
    const y = BigInt(line);
    return (BigInt(2) * x + y) / (BigInt(2) * y);
  };
  return Number(upTo(before + now) - upTo(before));
}

/**
 * The GST inside `returning` units of a line whose GST was `lineTax`, worked on one half and
 * doubled, so CGST and SGST stay equal. Cumulative like `returnValue`: a line returned in several
 * goes gives back exactly its GST, never a paisa more or less.
 */
export function returnTax(
  lineTax: Paise,
  lineQuantity: number,
  alreadyReturned: number,
  returning: number,
): Paise {
  assertPaise(lineTax, "A line's GST");
  const half = Math.floor(lineTax / 2);
  return 2 * returnValue(half, lineQuantity, alreadyReturned, returning);
}

/**
 * GST that comes back when goods worth `value` (holding `goodsTax` GST) are refunded `refund`:
 * the same share as the money. A full refund gives it all back; no refund gives none back.
 */
export function refundedTax(goodsTax: Paise, value: Paise, refund: Paise): Paise {
  assertPaise(goodsTax, "The goods' GST");
  if (value <= 0 || refund <= 0 || goodsTax === 0) return 0;
  if (refund >= value) return goodsTax;
  const x = BigInt(Math.floor(goodsTax / 2)) * BigInt(refund);
  const y = BigInt(value);
  return 2 * Number((BigInt(2) * x + y) / (BigInt(2) * y));
}

export interface TaxedLine {
  id: string;
  quantity: number;
  /** Paise: what the customer paid for the whole line, GST included. */
  total: Paise;
  /** Paise: the line's GST as sold. */
  tax: Paise;
}

export interface TaxedReturn {
  items: { saleItemId: string; quantity: number }[];
  /** Paise. */
  value: Paise;
  refund: Paise;
}

export interface ReturnLineTax {
  saleItemId: string;
  quantity: number;
  /** Paise: what these units were worth, and the GST inside them. */
  value: Paise;
  goodsTax: Paise;
  /** Paise: this line's share of the refund, and the GST given back with it. */
  refund: Paise;
  refundTax: Paise;
}

/**
 * For each return (oldest first), line by line: what came back, the GST inside it, and the GST
 * given back with the refund (the same share as the money). Totals are the sums of the lines.
 */
export function returnTaxes(
  lines: TaxedLine[],
  returns: TaxedReturn[],
): { goodsTax: Paise; refundedTax: Paise; lines: ReturnLineTax[] }[] {
  const byId = new Map(lines.map((line) => [line.id, line]));
  const returnedBefore = new Map<string, number>();
  const exact = (value: number) => Math.round(value * 1000) / 1000;
  return returns.map((ret) => {
    // One return can name a line in several pieces (one per stock batch).
    const perLine = new Map<string, number>();
    for (const item of ret.items) {
      perLine.set(item.saleItemId, exact((perLine.get(item.saleItemId) ?? 0) + item.quantity));
    }
    const parts: ReturnLineTax[] = [];
    for (const [id, quantity] of perLine) {
      const line = byId.get(id);
      if (!line) continue;
      const before = returnedBefore.get(id) ?? 0;
      parts.push({
        saleItemId: id,
        quantity,
        value: returnValue(line.total, line.quantity, before, quantity),
        goodsTax: returnTax(line.tax, line.quantity, before, quantity),
        refund: 0,
        refundTax: 0,
      });
      returnedBefore.set(id, exact(before + quantity));
    }
    const refunds = allocate(
      Math.min(ret.refund, ret.value),
      parts.map((part) => part.value),
    );
    parts.forEach((part, index) => {
      part.refund = refunds[index] ?? 0;
      part.refundTax = refundedTax(part.goodsTax, part.value, part.refund);
    });
    return {
      goodsTax: parts.reduce((sum, part) => sum + part.goodsTax, 0),
      refundedTax: parts.reduce((sum, part) => sum + part.refundTax, 0),
      lines: parts,
    };
  });
}
