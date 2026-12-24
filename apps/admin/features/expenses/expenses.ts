import { redirectToSignInIfUnauthorized } from "../../lib/auth";
import { logAudit } from "../../lib/audit";
import { accountLabel } from "../../lib/payment-options";
import { formatDate, formatPrice } from "../../lib/stock-display";
import { ensureStoreId } from "../../lib/storeContext";
import { apiFetch } from "../../lib/apiFetch";
import type { PaymentStatus } from "../../lib/paymentStatus";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** One thing paid for on a bill: what it was and what it cost. Its category is the bill's. */
export interface ExpenseLine {
  description: string;
  amount: number;
}

/**
 * A bill the shop owes or has paid. A pending bill has been received but not paid yet - it
 * names no account and moves no money until it is marked paid.
 */
export interface Expense {
  id: string;
  /** ISO date, YYYY-MM-DD: the date on the bill. */
  date: string;
  /** Who is owed / was paid. */
  payee?: string;
  /** The bill or receipt number, if there is one. */
  reference?: string;
  note?: string;
  status: "pending" | "paid";
  /** Pending bills: when it falls due, if the bill says. */
  dueDate?: string;
  /** Paid bills: the day it was paid. */
  paidDate?: string;
  /** The account the money was paid from; absent while pending. */
  accountId?: string;
  /** The bill's one category: every line sits under it. The name is as shown. */
  category: string;
  categoryId: string;
  lines: ExpenseLine[];
  total: number;
}

/** A stock purchase in the Expenses list. It is only shown here: it is changed and paid on its own page. */
export interface PurchaseRow {
  type: "purchase";
  id: string;
  /** ISO date, YYYY-MM-DD: the purchase date. */
  date: string;
  /** The vendor. */
  payee: string;
  /** The invoice number, if there is one. */
  reference?: string;
  total: number;
  owed: number;
  paymentStatus: PaymentStatus;
}

export interface BillRow extends Expense {
  type: "bill";
}

/** A row of the Expenses list. */
export type ExpenseRow = BillRow | PurchaseRow;

export interface ExpenseLineInput {
  description: string;
  amount: number;
}

export interface ExpenseInput {
  date: string;
  payee: string;
  reference: string;
  note: string;
  status: "pending" | "paid";
  /** Pending only; "" for none. */
  dueDate: string;
  /** Paid only. */
  accountId: string;
  paidDate: string;
  categoryId: string;
  lines: ExpenseLineInput[];
}

interface ExpenseResponse {
  id: string;
  date: string;
  payee: string | null;
  reference: string | null;
  note: string | null;
  status: "pending" | "paid";
  dueDate: string | null;
  paidDate: string | null;
  accountId: string | null;
  categoryId: string;
  category: string;
  total: string;
  lines: { description: string; amount: string }[];
}

function toExpense(response: ExpenseResponse): Expense {
  return {
    id: response.id,
    date: response.date,
    payee: response.payee ?? undefined,
    reference: response.reference ?? undefined,
    note: response.note ?? undefined,
    status: response.status,
    dueDate: response.dueDate ?? undefined,
    paidDate: response.paidDate ?? undefined,
    accountId: response.accountId ?? undefined,
    categoryId: response.categoryId,
    category: response.category,
    total: Number(response.total),
    lines: response.lines.map((line) => ({
      description: line.description,
      amount: Number(line.amount),
    })),
  };
}

interface PurchaseRowResponse {
  type: "purchase";
  id: string;
  date: string;
  payee: string;
  reference: string | null;
  total: string;
  owedAmount: string;
  paymentStatus: PaymentStatus;
}

function toRow(response: (ExpenseResponse & { type: "bill" }) | PurchaseRowResponse): ExpenseRow {
  if (response.type === "bill") return { type: "bill", ...toExpense(response) };
  return {
    type: "purchase",
    id: response.id,
    date: response.date,
    payee: response.payee,
    reference: response.reference ?? undefined,
    total: Number(response.total),
    owed: Number(response.owedAmount),
    paymentStatus: response.paymentStatus,
  };
}

async function parseError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? "Something went wrong.";
  } catch {
    return "Something went wrong.";
  }
}

/** What the list is narrowed to. Categories and accounts are ids. */
export interface ExpenseQuery {
  q?: string;
  /** Only bills, or only stock purchases; both when left out. */
  type?: "bill" | "purchase";
  status?: "pending" | "paid";
  from?: string;
  to?: string;
  categories?: string[];
  accounts?: string[];
}

export interface ExpensesPage {
  items: ExpenseRow[];
  /** How many bills and purchases match, across every page. */
  total: number;
  /** The page the server sent (asking past the end gets the last one). */
  page: number;
  pageSize: number;
}

/** The tiles above the list, over every matching bill and purchase. */
export interface ExpensesSummary {
  /** Paid on bills and purchases dated in the period: paidBills + paidPurchases. */
  paid: number;
  paidBills: number;
  paidPurchases: number;
  /** Everything unpaid, whatever the dates. */
  toPay: number;
  toPayBills: number;
  toPayPurchases: number;
  overdueBills: number;
  bills: number;
  items: number;
  purchases: number;
  biggestCategory: { name: string; spent: number } | null;
}

async function expenseQueryString(query: ExpenseQuery, extra: Record<string, string> = {}) {
  const params = new URLSearchParams({
    storeId: await ensureStoreId(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    ...extra,
  });
  if (query.q?.trim()) params.set("q", query.q.trim());
  if (query.type) params.set("type", query.type);
  if (query.status) params.set("status", query.status);
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.categories?.length) params.set("categories", query.categories.join(","));
  if (query.accounts?.length) params.set("accounts", query.accounts.join(","));
  return params;
}

async function readExpenses<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await apiFetch(`${API_URL}${path}`, { credentials: "include", signal });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new Error(await parseError(response));
  }
  return (await response.json()) as T;
}

/** One page of the store's bills and purchases, newest first - requires "expenses:view". */
export async function listExpensesPage(
  query: ExpenseQuery,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<ExpensesPage> {
  const params = await expenseQueryString(query, {
    page: String(page),
    pageSize: String(pageSize),
  });
  const data = await readExpenses<{
    items: Parameters<typeof toRow>[0][];
    total: number;
    page: number;
    pageSize: number;
  }>(`/expenses?${params}`, signal);
  return { ...data, items: data.items.map(toRow) };
}

/** The tiles over everything the query matches - requires "expenses:view". */
export async function getExpensesSummary(
  query: ExpenseQuery,
  signal?: AbortSignal,
): Promise<ExpensesSummary> {
  const params = await expenseQueryString(query);
  const data = await readExpenses<{
    paid: string;
    paidBills: string;
    paidPurchases: string;
    toPay: string;
    toPayBills: number;
    toPayPurchases: number;
    overdueBills: number;
    bills: number;
    items: number;
    purchases: number;
    biggestCategory: { name: string; spent: string } | null;
  }>(`/expenses/summary?${params}`, signal);
  return {
    ...data,
    paid: Number(data.paid),
    paidBills: Number(data.paidBills),
    paidPurchases: Number(data.paidPurchases),
    toPay: Number(data.toPay),
    biggestCategory: data.biggestCategory
      ? { name: data.biggestCategory.name, spent: Number(data.biggestCategory.spent) }
      : null,
  };
}

/** The fields of a bill as the audit log shows them. */
function snapshot(expense: Expense) {
  return {
    Date: formatDate(expense.date),
    Vendor: expense.payee ?? null,
    "Bill number": expense.reference ?? null,
    Items: expense.lines
      .map((line) => `${line.description || expense.category} ${formatPrice(line.amount)}`)
      .join(", "),
    Category: expense.category,
    Total: formatPrice(expense.total),
    Status: expense.status === "paid" ? "Paid" : "To pay",
    Due: expense.dueDate ? formatDate(expense.dueDate) : null,
    "Paid on": expense.paidDate ? formatDate(expense.paidDate) : null,
    "Paid from": expense.accountId ? accountLabel(expense.accountId) : null,
    Note: expense.note ?? null,
  };
}

const labelOf = (expense: Expense) =>
  `${expense.payee ?? expense.category} · ${formatPrice(expense.total)}`;

/** Adds a bill - requires "expenses:edit". Returns the bill, or an error message. */
export async function addExpense(input: ExpenseInput): Promise<Expense | string> {
  const storeId = await ensureStoreId();
  const response = await apiFetch(`${API_URL}/expenses`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ storeId, ...input }),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    return await parseError(response);
  }
  const expense = toExpense((await response.json()) as ExpenseResponse);
  logAudit({
    action: "created",
    module: "Expenses",
    entity: "Expense",
    label: labelOf(expense),
    before: null,
    after: snapshot(expense),
  });
  return expense;
}

/** Saves changes to a bill - requires "expenses:edit". Returns an error message, or null. */
export async function editExpense(previous: Expense, input: ExpenseInput): Promise<string | null> {
  const response = await apiFetch(`${API_URL}/expenses/${previous.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    return await parseError(response);
  }
  const expense = toExpense((await response.json()) as ExpenseResponse);
  logAudit({
    action: "updated",
    module: "Expenses",
    entity: "Expense",
    label: labelOf(expense),
    before: snapshot(previous),
    after: snapshot(expense),
  });
  return null;
}

/** Marks a pending bill paid from an account - requires "expenses:edit". Returns an error message, or null. */
export async function payExpense(
  previous: Expense,
  accountId: string,
  paidDate: string,
): Promise<string | null> {
  const response = await apiFetch(`${API_URL}/expenses/${previous.id}/pay`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ accountId, paidDate }),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    return await parseError(response);
  }
  const expense = toExpense((await response.json()) as ExpenseResponse);
  logAudit({
    action: "updated",
    module: "Expenses",
    entity: "Expense",
    label: labelOf(expense),
    before: snapshot(previous),
    after: snapshot(expense),
  });
  return null;
}

/** Deletes a bill; a paid one's money goes back into its account - requires "expenses:delete". */
export async function deleteExpense(expense: Expense): Promise<string | null> {
  const response = await apiFetch(`${API_URL}/expenses/${expense.id}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    return await parseError(response);
  }
  logAudit({
    action: "deleted",
    module: "Expenses",
    entity: "Expense",
    label: labelOf(expense),
    before: snapshot(expense),
    after: null,
  });
  return null;
}

/** A pending bill whose due date has passed. */
export function isOverdue(expense: Expense, today: string): boolean {
  return expense.status === "pending" && expense.dueDate !== undefined && expense.dueDate < today;
}
