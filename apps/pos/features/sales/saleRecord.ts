// One sale made on this till, exactly as it is saved, printed and later uploaded. A snapshot:
// later changes to names, prices, customers or methods never alter it. All money is whole paise.
// The full field list is in docs/pos-step-a-logic.md.

/** Raised when the shape below changes, so the server can still read sales queued by an older app. */
export const SALE_VERSION = 1;

/** The server's limit on lines in one sale. */
export const MAX_SALE_LINES = 200;

export interface SaleRecordLine {
  itemId: string;
  variantId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  /** quantity x unit price, before any discount. */
  gross: number;
  /** This line's share of the bill discount. */
  billShare: number;
  net: number;
  note: string;
}

export interface SaleRecordPayment {
  methodId: string;
  code: string;
  /** Only for the receipt - the method is identified by its id. */
  name: string;
  amount: number;
  /** For cash: what the customer handed over, when the cashier entered it. */
  tendered?: number;
}

export interface SaleRecord {
  version: typeof SALE_VERSION;
  id: string;
  storeId: string;
  deviceId: string;
  receiptNumber: string;
  /** Tablet time, ISO 8601 in UTC. */
  soldAt: string;
  cashier: { membershipId: string; name: string };
  /** null for a walk-in customer. */
  customer: { id: string; name: string } | null;
  lines: SaleRecordLine[];
  /** `value` is rupees or a percentage as applied; `amount` is the paise really taken off. */
  billDiscount: { type: "amount" | "percent"; value: number; amount: number } | null;
  subtotal: number;
  total: number;
  payments: SaleRecordPayment[];
  /** Total change given back. */
  change: number;
}

/** Everything about the sale that is fixed at the tap, before it has a receipt number. */
export interface SaleDraft {
  id: string;
  storeId: string;
  deviceId: string;
  soldAt: Date;
  cashier: SaleRecord["cashier"];
  customer: SaleRecord["customer"];
  lines: {
    itemId: string;
    variantId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    note: string;
  }[];
  /** The shared calculator's figures for those lines, in the same order. */
  priced: {
    lines: { gross: number; billShare: number; net: number }[];
    subtotal: number;
    billDiscount: number;
    total: number;
  };
  discountText: string;
  discountKind: "amount" | "percent";
  payments: SaleRecordPayment[];
}

function appliedDiscount(draft: SaleDraft): SaleRecord["billDiscount"] {
  const amount = draft.priced.billDiscount;
  if (amount <= 0) return null;
  const typed = Number(draft.discountText);
  // The server refuses a percentage above 100, and anything above it takes 100% anyway.
  const value = draft.discountKind === "percent" ? Math.min(typed, 100) : typed;
  return { type: draft.discountKind, value, amount };
}

/** The finished record, once the save step has taken a receipt number. */
export function buildSaleRecord(draft: SaleDraft, receiptNumber: string): SaleRecord {
  const { priced } = draft;
  // A bill that comes to nothing is paid by nothing.
  const payments = priced.total === 0 ? [] : draft.payments.filter((p) => p.amount > 0);
  return {
    version: SALE_VERSION,
    id: draft.id,
    storeId: draft.storeId,
    deviceId: draft.deviceId,
    receiptNumber,
    soldAt: draft.soldAt.toISOString(),
    cashier: draft.cashier,
    customer: draft.customer,
    lines: draft.lines.map((line, index) => {
      const figures = priced.lines[index];
      if (!figures) throw new Error("A sale line has no price.");
      return {
        itemId: line.itemId,
        variantId: line.variantId,
        name: line.name,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        gross: figures.gross,
        billShare: figures.billShare,
        net: figures.net,
        note: line.note,
      };
    }),
    billDiscount: appliedDiscount(draft),
    subtotal: priced.subtotal,
    total: priced.total,
    payments,
    change: payments.reduce(
      (sum, p) => sum + (p.tendered !== undefined ? Math.max(p.tendered - p.amount, 0) : 0),
      0,
    ),
  };
}
