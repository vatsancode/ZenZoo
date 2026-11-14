import { returnValue, type Paise } from "@zenzoo/pricing";
import { CASH, MOCK_PAYMENT_OPTIONS, ON_ACCOUNT } from "../payment/paymentOptions";

// UI-stage mock with the same shape as the admin's sales (apps/admin/features/sales/sales.ts),
// in paise like the rest of the POS. Replaced by the till's local sales, which sync uploads.

export const STORE_CREDIT = "STORE_CREDIT";

export interface SaleLine {
  /** The sale line's own id - what a return names. */
  id: string;
  name: string;
  quantity: number;
  unitPrice: Paise;
  /** Paise taken off this line by its own discount. */
  discount: Paise;
  /** How many of these the customer has brought back. */
  returned: number;
}

/** One way a sale was paid: how much, by what method, into which account. */
export interface SalePayment {
  method: string;
  accountId: string;
  amount: Paise;
  /** For cash: what the customer handed over, when it was more than `amount`. */
  tendered?: Paise;
}

/**
 * How the customer is made whole.
 * - money: paid back to the customer
 * - credit: kept as store credit on their account (needs a known customer)
 * - none: nothing paid back
 */
export type RefundMode = "money" | "credit" | "none";

export interface SaleReturn {
  id: string;
  /** What is printed on the credit slip, e.g. RET-0001. */
  number: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  reason: string;
  items: { lineId: string; name: string; quantity: number }[];
  /** What the returned goods were worth to the customer. */
  value: Paise;
  refund: { mode: RefundMode; amount: Paise; method?: string; accountId?: string };
}

export interface Sale {
  id: string;
  /** What is printed on the bill, e.g. T1-0007. */
  number: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  customerId?: string;
  customerName: string;
  phone?: string;
  lines: SaleLine[];
  /** Before any discount. */
  subtotal: Paise;
  lineDiscounts: Paise;
  billDiscount: Paise;
  total: Paise;
  payments: SalePayment[];
  /** Left unpaid and put on the customer's account. */
  dueAmount?: Paise;
  /** Store credit spent on this sale. */
  creditUsed?: Paise;
  returns?: SaleReturn[];
  /** Cancelled: stays on record (and keeps its number) but counts for nothing. */
  voided?: boolean;
  voidReason?: string;
}

export const RETURN_REASONS = [
  "Wrong order",
  "Food not as expected",
  "Quality issue",
  "Changed their mind",
  "Other",
] as const;

// ------------------------------------------------------------------ maths

export function lineNet(line: SaleLine): Paise {
  return Math.round(line.quantity * line.unitPrice) - line.discount;
}

export function saleDiscountTotal(sale: Sale): Paise {
  return sale.lineDiscounts + sale.billDiscount;
}

export function saleRefundTotal(sale: Sale): Paise {
  return (sale.returns ?? []).reduce((sum, ret) => sum + ret.refund.amount, 0);
}

export function saleUnits(sale: Sale): number {
  return sale.lines.reduce((sum, line) => sum + line.quantity, 0);
}

/** Money taken now across every way a sale was paid. */
export function paidNow(sale: Sale): Paise {
  return sale.payments.reduce((sum, payment) => sum + payment.amount, 0);
}

/** The method codes a sale used, store credit and paying later included. */
export function saleMethods(sale: Sale): string[] {
  return [
    ...sale.payments.map((payment) => payment.method),
    ...((sale.creditUsed ?? 0) > 0 ? [STORE_CREDIT] : []),
    ...((sale.dueAmount ?? 0) > 0 ? [ON_ACCOUNT] : []),
  ];
}

export function methodLabel(code: string): string {
  if (code === STORE_CREDIT) return "Store credit";
  if (code === ON_ACCOUNT) return "On account";
  return MOCK_PAYMENT_OPTIONS.methods.find((method) => method.code === code)?.name ?? code;
}

export function accountLabel(id: string): string {
  return MOCK_PAYMENT_OPTIONS.accounts.find((account) => account.id === id)?.name ?? "Account";
}

/** However the sale was paid, in words: "UPI + Cash", "Store credit". */
export function salePaymentLabel(sale: Sale): string {
  const methods = Array.from(new Set(saleMethods(sale)));
  return methods.length === 0 ? "-" : methods.map(methodLabel).join(" + ");
}

export type SaleStatus = "completed" | "partly_returned" | "returned" | "voided";

export const SALE_STATUS_LABEL: Record<SaleStatus, string> = {
  completed: "Completed",
  partly_returned: "Partly returned",
  returned: "Returned",
  voided: "Cancelled",
};

export function returnableOf(line: SaleLine): number {
  return Math.max(line.quantity - line.returned, 0);
}

export function canReturnSale(sale: Sale): boolean {
  return !sale.voided && sale.lines.some((line) => returnableOf(line) > 0);
}

export function saleStatus(sale: Sale): SaleStatus {
  if (sale.voided) return "voided";
  const returned = sale.lines.reduce((sum, line) => sum + line.returned, 0);
  if (returned === 0) return "completed";
  return canReturnSale(sale) ? "partly_returned" : "returned";
}

/**
 * What `quantity` more units of a line are worth to the customer: their share of what was paid for
 * the line, after its own discount and its share of the bill discount (the shared maths the server uses).
 */
export function returnValueOf(sale: Sale, line: SaleLine, quantity: number): Paise {
  const afterLines = sale.subtotal - sale.lineDiscounts;
  const lineTotal =
    afterLines > 0
      ? Math.round((lineNet(line) * (afterLines - sale.billDiscount)) / afterLines)
      : lineNet(line);
  return returnValue(lineTotal, line.quantity, line.returned, quantity);
}

// ------------------------------------------------------------------ dates

const pad = (value: number) => String(value).padStart(2, "0");

export const isoDate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function daysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return isoDate(date);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11-12" -> "12 Nov 2026". */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return `${day} ${MONTHS[month - 1] ?? ""} ${year}`;
}

export interface DatePreset {
  id: string;
  label: string;
  from: string;
  to: string;
}

export function datePresets(): DatePreset[] {
  const now = new Date();
  const monthStart = isoDate(new Date(now.getFullYear(), now.getMonth(), 1));
  const lastMonthStart = isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const lastMonthEnd = isoDate(new Date(now.getFullYear(), now.getMonth(), 0));
  return [
    { id: "today", label: "Today", from: daysAgo(0), to: daysAgo(0) },
    { id: "yesterday", label: "Yesterday", from: daysAgo(1), to: daysAgo(1) },
    { id: "7d", label: "Last 7 days", from: daysAgo(6), to: daysAgo(0) },
    { id: "30d", label: "Last 30 days", from: daysAgo(29), to: daysAgo(0) },
    { id: "month", label: "This month", from: monthStart, to: daysAgo(0) },
    { id: "lastMonth", label: "Last month", from: lastMonthStart, to: lastMonthEnd },
  ];
}

// ------------------------------------------------------------------ mock sales

const [CASH_DRAWER, HDFC, ICICI] = MOCK_PAYMENT_OPTIONS.accounts.map((account) => account.id) as [
  string,
  string,
  string,
];

const rupees = (value: number): Paise => Math.round(value * 100);

function line(
  id: string,
  name: string,
  quantity: number,
  price: number,
  discount = 0,
  returned = 0,
): SaleLine {
  return {
    id,
    name,
    quantity,
    unitPrice: rupees(price),
    discount: rupees(discount),
    returned,
  };
}

interface Draft {
  n: number;
  ago: number;
  customer?: { id: string; name: string; phone: string };
  lines: SaleLine[];
  billDiscount?: number;
  payments: { method: string; account: string; amount: number; tendered?: number }[];
  due?: number;
  credit?: number;
  voided?: string;
  returns?: SaleReturn[];
}

function build(draft: Draft): Sale {
  const subtotal = draft.lines.reduce(
    (sum, item) => sum + Math.round(item.quantity * item.unitPrice),
    0,
  );
  const lineDiscounts = draft.lines.reduce((sum, item) => sum + item.discount, 0);
  const billDiscount = rupees(draft.billDiscount ?? 0);
  return {
    id: `sale-${draft.n}`,
    number: `T1-${String(draft.n).padStart(4, "0")}`,
    date: daysAgo(draft.ago),
    customerId: draft.customer?.id,
    customerName: draft.customer?.name ?? "Walk-in customer",
    phone: draft.customer?.phone,
    lines: draft.lines,
    subtotal,
    lineDiscounts,
    billDiscount,
    total: subtotal - lineDiscounts - billDiscount,
    payments: draft.payments.map((payment) => ({
      method: payment.method,
      accountId: payment.account,
      amount: rupees(payment.amount),
      ...(payment.tendered ? { tendered: rupees(payment.tendered) } : {}),
    })),
    ...(draft.due ? { dueAmount: rupees(draft.due) } : {}),
    ...(draft.credit ? { creditUsed: rupees(draft.credit) } : {}),
    ...(draft.returns ? { returns: draft.returns } : {}),
    ...(draft.voided ? { voided: true, voidReason: draft.voided } : {}),
  };
}

const ananya = { id: "c1", name: "Ananya Rao", phone: "98450 11223" };
const karthik = { id: "c2", name: "Karthik Nair", phone: "99001 44556" };
const meera = { id: "c3", name: "Meera Iyer", phone: "98860 77881" };

export const SEED_SALES: Sale[] = [
  build({
    n: 14,
    ago: 0,
    lines: [line("l1", "Filter Coffee", 2, 60), line("l2", "Masala Dosa", 1, 120)],
    payments: [{ method: CASH, account: CASH_DRAWER, amount: 240, tendered: 300 }],
  }),
  build({
    n: 13,
    ago: 0,
    customer: ananya,
    lines: [
      line("l1", "Paneer Butter Masala", 1, 280),
      line("l2", "Butter Naan", 3, 45, 15),
      line("l3", "Sweet Lassi", 2, 80),
    ],
    billDiscount: 20,
    payments: [{ method: "UPI", account: HDFC, amount: 540 }],
  }),
  build({
    n: 12,
    ago: 0,
    lines: [line("l1", "Cold Coffee", 1, 140)],
    payments: [{ method: "CARD", account: ICICI, amount: 140 }],
  }),
  build({
    n: 11,
    ago: 1,
    customer: karthik,
    lines: [line("l1", "Veg Biryani", 4, 220), line("l2", "Raita", 4, 40)],
    payments: [{ method: CASH, account: CASH_DRAWER, amount: 500 }],
    due: 540,
  }),
  build({
    n: 10,
    ago: 1,
    lines: [line("l1", "Masala Chai", 3, 30), line("l2", "Samosa", 3, 25)],
    payments: [
      { method: CASH, account: CASH_DRAWER, amount: 100 },
      { method: "UPI", account: HDFC, amount: 65 },
    ],
  }),
  build({
    n: 9,
    ago: 2,
    customer: meera,
    lines: [line("l1", "Chicken Burger", 2, 190, 0, 1), line("l2", "French Fries", 2, 110)],
    payments: [{ method: "UPI", account: HDFC, amount: 600 }],
    returns: [
      {
        id: "ret-1",
        number: "RET-0001",
        date: daysAgo(2),
        reason: "Food not as expected",
        items: [{ lineId: "l1", name: "Chicken Burger", quantity: 1 }],
        value: rupees(190),
        refund: { mode: "money", amount: rupees(190), method: "UPI", accountId: HDFC },
      },
    ],
  }),
  build({
    n: 8,
    ago: 3,
    lines: [line("l1", "Mango Shake", 2, 120)],
    payments: [{ method: CASH, account: CASH_DRAWER, amount: 240 }],
    voided: "Customer left before it was made",
  }),
  build({
    n: 7,
    ago: 4,
    customer: ananya,
    lines: [line("l1", "Idli Sambar", 2, 70), line("l2", "Filter Coffee", 2, 60)],
    payments: [{ method: "UPI", account: HDFC, amount: 210 }],
    credit: 50,
  }),
  build({
    n: 6,
    ago: 6,
    lines: [line("l1", "Paneer Tikka", 1, 260), line("l2", "Lime Soda", 2, 70)],
    payments: [{ method: "CARD", account: ICICI, amount: 400 }],
  }),
  build({
    n: 5,
    ago: 9,
    lines: [line("l1", "Veg Thali", 3, 180, 30)],
    payments: [{ method: CASH, account: CASH_DRAWER, amount: 510 }],
  }),
  build({
    n: 4,
    ago: 13,
    customer: karthik,
    lines: [line("l1", "Chicken Biryani", 2, 260)],
    payments: [{ method: "UPI", account: HDFC, amount: 520 }],
  }),
  build({
    n: 3,
    ago: 20,
    lines: [line("l1", "Filter Coffee", 1, 60), line("l2", "Vada", 2, 35)],
    payments: [{ method: CASH, account: CASH_DRAWER, amount: 130 }],
  }),
  build({
    n: 2,
    ago: 27,
    customer: meera,
    lines: [line("l1", "Gulab Jamun", 4, 50), line("l2", "Masala Chai", 2, 30)],
    payments: [{ method: "UPI", account: HDFC, amount: 260 }],
  }),
  build({
    n: 1,
    ago: 33,
    lines: [line("l1", "Veg Sandwich", 2, 90)],
    payments: [{ method: CASH, account: CASH_DRAWER, amount: 180 }],
  }),
];
