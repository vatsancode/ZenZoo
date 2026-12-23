import { NEGATIVE_BALANCE_MESSAGE } from "../../shared/negativeBalance";
import { UserFacingError } from "../../shared/errors";
export interface ExpenseLineInput {
  description?: string;
  amount: number;
}

export interface ExpenseInput {
  /** The bill's date, YYYY-MM-DD. */
  date: string;
  /** The bill's one category: every line sits under it. */
  categoryId: string;
  payee?: string;
  reference?: string;
  note?: string;
  status: "pending" | "paid";
  /** Pending bills only: when it falls due. */
  dueDate?: string;
  /** Paid bills only. */
  accountId?: string;
  paidDate?: string;
  lines: ExpenseLineInput[];
}

export interface CleanExpense {
  date: Date;
  payee: string | null;
  reference: string | null;
  note: string | null;
  status: "pending" | "paid";
  dueDate: Date | null;
  paidDate: Date | null;
  accountId: string | null;
  categoryId: string;
  total: number;
  lines: { description: string; amount: number }[];
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const round = (value: number) => Math.round(value * 100) / 100;

function toDay(value: string | undefined, message: string): Date | null {
  if (value === undefined || value === "") return null;
  if (!ISO_DAY.test(value) || Number.isNaN(new Date(value).getTime()))
    throw new UserFacingError(message);
  return new Date(value);
}

/**
 * A paid date can't be in the future. The server doesn't know the shop's time zone, so "today" is
 * the latest date anywhere on earth (UTC+14): a shop is never refused its own today, and nothing
 * later than that gets through.
 */
export function assertPaidNotFuture(day: string, now = new Date()): void {
  const latestToday = new Date(now.getTime() + 14 * 3600_000).toISOString().slice(0, 10);
  if (day > latestToday) throw new UserFacingError("The paid date can't be in the future.");
}

/** The rules every saved bill follows, as friendly sentences. The database repeats them as constraints. */
export function cleanExpense(input: ExpenseInput): CleanExpense {
  const date = toDay(input.date, "Choose the date.");
  if (!date) throw new UserFacingError("Choose the date.");

  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw new UserFacingError("Add at least one item.");
  }
  // One category per bill: every line sits under it.
  if (!input.categoryId) throw new UserFacingError("Choose a category.");
  const lines = input.lines.map((line) => {
    const amount = round(Number(line.amount));
    if (!(amount > 0)) throw new UserFacingError("Every item needs an amount more than zero.");
    return { description: (line.description ?? "").trim(), amount };
  });
  const total = round(lines.reduce((sum, line) => sum + line.amount, 0));

  if (input.status !== "paid" && input.status !== "pending") {
    throw new UserFacingError("Choose paid or pending.");
  }

  let paidDate: Date | null = null;
  let accountId: string | null = null;
  let dueDate: Date | null = null;
  if (input.status === "paid") {
    if (!input.accountId) throw new UserFacingError("Choose the account it was paid from.");
    accountId = input.accountId;
    paidDate = toDay(input.paidDate, "Choose the date it was paid.") ?? date;
    assertPaidNotFuture(paidDate.toISOString().slice(0, 10));
  } else {
    dueDate = toDay(input.dueDate, "Choose a valid due date.");
  }

  return {
    date,
    payee: input.payee?.trim() || null,
    reference: input.reference?.trim() || null,
    note: input.note?.trim() || null,
    status: input.status,
    dueDate,
    paidDate,
    accountId,
    categoryId: input.categoryId,
    total,
    lines,
  };
}

/**
 * The database's own rejections, as sentences for the person. Anything not recognised is passed on
 * untouched, so the capability layer logs it and shows the generic message instead.
 */
export function friendlyExpenseError(error: unknown): Error {
  const message = error instanceof Error ? error.message : "";
  if (/not enough balance/i.test(message)) {
    return new UserFacingError(NEGATIVE_BALANCE_MESSAGE);
  }
  if (/expenses_category_fk/i.test(message)) {
    return new UserFacingError("That category doesn't exist.");
  }
  if (/expenses_account_fk/i.test(message)) {
    return new UserFacingError("That account doesn't exist.");
  }
  return error instanceof Error ? error : new Error("Unknown error while saving an expense.");
}
