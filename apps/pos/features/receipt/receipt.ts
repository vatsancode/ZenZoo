import type { Paise } from "@zenzoo/pricing";

// What a receipt says (ReceiptData) and how this store likes it laid out (ReceiptTemplate), kept
// apart: the data comes from the sale, the template will come from the admin's Receipt settings
// and be cached on the till. UI stage: the template below is a fixed default shaped like what the
// admin will later send. Plain English and plain digits only - no rupee sign or other symbols - so
// every printer prints it the same.

export interface ReceiptTemplate {
  storeName: string;
  addressLines: string[];
  phone: string;
  footerLines: string[];
  showCustomer: boolean;
  /** Show "2 x 60.00" under each item. Off: the item and its total on one line. */
  showItemRate: boolean;
}

export const DEFAULT_TEMPLATE: ReceiptTemplate = {
  storeName: "ZenZoo Cafe",
  addressLines: ["12 Main Street", "Bengaluru 560001"],
  phone: "Ph: 080 1234 5678",
  footerLines: ["Thank you! Visit again."],
  showCustomer: true,
  showItemRate: true,
};

export interface ReceiptLine {
  name: string;
  quantity: number;
  unitPrice: Paise;
  total: Paise;
}

export interface ReceiptPayment {
  label: string;
  amount: Paise;
}

export interface ReceiptData {
  number: string;
  /** Already written out, e.g. "14 Nov 2026 4:42 PM". */
  when: string;
  customerName: string;
  lines: ReceiptLine[];
  subtotal: Paise;
  discount: Paise;
  total: Paise;
  payments: ReceiptPayment[];
  changeGiven: Paise;
  /** A copy of a receipt already given out: printed with a DUPLICATE line on top. */
  duplicate?: boolean;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "14 Nov 2026 4:42 PM" */
export function formatWhen(date: Date): string {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()} ${hours % 12 || 12}:${minutes} ${hours < 12 ? "AM" : "PM"}`;
}

// UI stage: the till numbers its own receipts (prefix per till, so two tills never clash). It
// carries on from the last sale in the mock sales list.
let receiptSeq = 14;
export function nextReceiptNumber(): string {
  receiptSeq += 1;
  return `T1-${String(receiptSeq).padStart(4, "0")}`;
}
