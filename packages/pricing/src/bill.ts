// A printed admin bill, worked out once from a saved sale (docs/admin-bill-printing-plan.md). The
// layouts (roll and A4) only lay out what this returns; every figure is decided here.

import type { Paise } from "./pricing";
import { toThousandths } from "./quantity";

/** The paper a store's bills print on. */
export type BillPaper = "a4" | "roll80" | "roll58";

export const DEFAULT_BILL_PAPER: BillPaper = "a4";

export const BILL_PAPERS: { value: BillPaper; label: string }[] = [
  { value: "a4", label: "A4 page" },
  { value: "roll80", label: "80 mm receipt roll" },
  { value: "roll58", label: "58 mm receipt roll" },
];

export function isBillPaper(value: unknown): value is BillPaper {
  return value === "a4" || value === "roll80" || value === "roll58";
}

export interface BillSaleLine {
  name: string;
  quantity: number;
  /** The unit's code, e.g. "kg" or "pcs". */
  unit: string;
  unitPrice: Paise;
  /** This line's own discount (not its share of the bill discount). */
  lineDiscount: Paise;
  /** What the customer paid for the line, after every discount, GST added on top included. */
  lineTotal: Paise;
  tax: Paise;
  /** Percent, e.g. 18. */
  gstRate: number;
  /** The GST was inside the price rather than added on top. */
  gstIncluded: boolean;
  hsnCode?: string | null;
}

export interface BillSale {
  number: string;
  /** ISO moment it was sold. */
  soldAt: string;
  storeName: string;
  /** Set on a GST sale. */
  gstin?: string | null;
  gstBusinessName?: string | null;
  /** As saved on the sale; absent on older sales. */
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  customerName: string;
  voided: boolean;
  lines: BillSaleLine[];
  /** Before any discount: the sum of quantity x price. */
  subtotal: Paise;
  lineDiscounts: Paise;
  billDiscount: Paise;
  total: Paise;
  /** Money taken now, one entry per way it was paid. */
  payments: { name: string; amount: Paise }[];
  /** Store credit spent on the sale. */
  creditUsed: Paise;
  /** Left to pay later, on the customer's account. */
  due: Paise;
}

export interface BillLine {
  name: string;
  quantity: number;
  unit: string;
  rate: Paise;
  /** quantity x rate, before discounts. */
  amount: Paise;
  /** The small line under the item: HSN, GST rate, its own discount. Null when there's nothing. */
  detail: string | null;
}

export interface BillRow {
  label: string;
  amount: Paise;
}

export interface BillTaxRow {
  rate: number;
  taxable: Paise;
  cgst: Paise;
  sgst: Paise;
}

export interface Bill {
  /** "TAX INVOICE" on a GST sale, otherwise null. */
  title: string | null;
  /** "CANCELLED" on a cancelled sale, otherwise null. */
  mark: string | null;
  /** The GST business name on a GST sale, the store's name otherwise. */
  heading: string;
  address: string | null;
  /** Phone and email, each on its own line, when the sale has them. */
  contact: string[];
  gstin: string | null;
  number: string;
  soldAt: string;
  customerName: string;
  lines: BillLine[];
  /** Subtotal, discount, GST added on top (CGST and SGST), and the total last. */
  totals: BillRow[];
  total: Paise;
  /** GST by rate, on a GST sale with any GST in it; empty otherwise. */
  taxTable: BillTaxRow[];
  /** Some GST was inside the prices (said under the tax table). */
  taxIncluded: boolean;
  /** How it was paid, including store credit and what is left to pay later. */
  payments: BillRow[];
}

const rate = (value: number) => `${Number(value.toFixed(2))}%`;

/** Rupees with two decimals and Indian digit grouping, e.g. 1,23,456.50. No rupee sign. */
export function billMoney(paise: Paise): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100).toLocaleString("en-IN");
  return `${sign}${rupees}.${String(abs % 100).padStart(2, "0")}`;
}

/** Everything a printed bill shows, from a saved sale. */
export function buildBill(sale: BillSale): Bill {
  const gst = Boolean(sale.gstin);

  const lines: BillLine[] = sale.lines.map((line) => {
    const detail: string[] = [];
    if (gst && line.hsnCode) detail.push(`HSN ${line.hsnCode}`);
    if (gst && line.gstRate > 0) {
      detail.push(`GST ${rate(line.gstRate)}${line.gstIncluded ? " incl." : ""}`);
    }
    if (line.lineDiscount > 0) detail.push(`Less ${billMoney(line.lineDiscount)}`);
    return {
      name: line.name,
      quantity: line.quantity,
      unit: line.unit,
      rate: line.unitPrice,
      // The same rounding the sale was priced with, so the lines add up to the subtotal.
      amount: Math.round((toThousandths(line.quantity) * line.unitPrice) / 1000),
      detail: detail.length > 0 ? detail.join("  ") : null,
    };
  });

  // GST added on top is part of the total; GST inside the price is only shown in the tax table.
  const addedTax = sale.lines.reduce((sum, line) => sum + (line.gstIncluded ? 0 : line.tax), 0);
  const totals: BillRow[] = [{ label: "Subtotal", amount: sale.subtotal }];
  const discount = sale.lineDiscounts + sale.billDiscount;
  if (discount > 0) totals.push({ label: "Discount", amount: -discount });
  if (gst && addedTax > 0) {
    totals.push({ label: "CGST", amount: addedTax / 2 }, { label: "SGST", amount: addedTax / 2 });
  }

  const byRate = new Map<number, BillTaxRow>();
  if (gst) {
    for (const line of sale.lines) {
      if (line.gstRate <= 0 || line.tax <= 0) continue;
      const row = byRate.get(line.gstRate) ?? { rate: line.gstRate, taxable: 0, cgst: 0, sgst: 0 };
      row.taxable += line.lineTotal - line.tax;
      row.cgst += line.tax / 2;
      row.sgst += line.tax / 2;
      byRate.set(line.gstRate, row);
    }
  }

  const payments: BillRow[] = sale.payments.map((payment) => ({
    label: payment.name,
    amount: payment.amount,
  }));
  if (sale.creditUsed > 0) payments.push({ label: "Store credit", amount: sale.creditUsed });
  if (sale.due > 0) payments.push({ label: "To pay later", amount: sale.due });

  return {
    title: gst ? "TAX INVOICE" : null,
    mark: sale.voided ? "CANCELLED" : null,
    heading: (gst && sale.gstBusinessName) || sale.storeName,
    address: sale.address || null,
    contact: [sale.phone ? `Phone ${sale.phone}` : "", sale.email ?? ""].filter(Boolean),
    gstin: sale.gstin || null,
    number: sale.number,
    soldAt: sale.soldAt,
    customerName: sale.customerName,
    lines,
    totals,
    total: sale.total,
    taxTable: [...byRate.values()].sort((a, b) => a.rate - b.rate),
    taxIncluded: gst && sale.lines.some((line) => line.gstIncluded && line.tax > 0),
    payments,
  };
}
