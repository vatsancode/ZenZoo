import type { Paise } from "@zenzoo/pricing";

// What a receipt says (ReceiptData) and how this store likes it laid out (ReceiptTemplate), kept
// apart: the data comes from the sale, the template will come from the admin's Receipt settings
// and be cached on the till. UI stage: the template below is a fixed default shaped like what the
// admin will later send. Until the admin's receipt header exists (MVP checklist item 3), the
// receipt shows the store's name from pairing and no address. Plain English and plain digits only -
// "Rs", never the rupee sign - so every printer prints it the same.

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
  storeName: "ZenZoo",
  addressLines: [],
  phone: "",
  footerLines: ["Thank you! Visit again."],
  showCustomer: true,
  showItemRate: true,
};

/** The template for this till's store: its name on top, in place of a logo. */
export function templateFor(storeName: string | null | undefined): ReceiptTemplate {
  const name = storeName?.trim();
  return name ? { ...DEFAULT_TEMPLATE, storeName: name } : DEFAULT_TEMPLATE;
}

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
  /** Some of it was paid in cash, so the cash drawer may open (never for a duplicate). */
  paidInCash?: boolean;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "14 Nov 2026 4:42 PM" */
export function formatWhen(date: Date): string {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()} ${hours % 12 || 12}:${minutes} ${hours < 12 ? "AM" : "PM"}`;
}
