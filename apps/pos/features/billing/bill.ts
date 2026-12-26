import type { Paise } from "@zenzoo/pricing";
import * as Crypto from "expo-crypto";

export interface BillLine {
  id: string;
  itemId: string;
  /** The exact variant sold - every item has at least one. */
  variantId: string;
  name: string;
  unitPrice: Paise;
  quantity: number;
  note: string;
}

export type DiscountKind = "amount" | "percent";

/** An open bill. Saved on the tablet as it is, so a new field must cope with older bills. */
export interface PosBill {
  id: string;
  /** Its number on this till, for "Bill 3". 0 for a QR order's bill. */
  number: number;
  /** What the cashier called it, such as "Table 4". Empty until they do. */
  name: string;
  /** What it is called when the cashier gave it no name. */
  defaultLabel: string;
  source: "counter" | "qr" | "table";
  /** Set when this bill came from a QR order. */
  qrOrderId?: string;
  /** On the counter till, for a table tablet's bill: which tablet, and which time it sent it. */
  table?: { tablet: string; version: number };
  /** On a table tablet: how many times this bill went to the counter. */
  sentVersion?: number;
  lines: BillLine[];
  discountText: string;
  discountKind: DiscountKind;
}

export const MAX_BILL_NAME = 30;

/** Unique for good: open bills outlive the app being closed, so a counter would repeat. */
export function newId(): string {
  return Crypto.randomUUID();
}

export function emptyBill(number: number): PosBill {
  return {
    id: newId(),
    number,
    name: "",
    defaultLabel: `Bill ${number}`,
    source: "counter",
    lines: [],
    discountText: "",
    discountKind: "percent",
  };
}

export function billLabel(bill: PosBill): string {
  return bill.name.trim() || bill.defaultLabel;
}

/** A counter bill with no items and no name: nothing would be lost with it. */
export function isBlank(bill: PosBill): boolean {
  return bill.source === "counter" && bill.lines.length === 0 && !bill.name.trim();
}

/** The empty bill "New bill" goes to instead of opening another: the active one first. */
export function blankToReuse(bills: PosBill[], active: PosBill): PosBill | undefined {
  return isBlank(active) ? active : bills.filter(isBlank).at(-1);
}
