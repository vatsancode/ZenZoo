import { Prisma } from "@prisma/client";
import { paymentOf, type PaymentStatus } from "../purchases/dto";

/** One line of a bill. Its category is the bill's. */
export interface ExpenseLineDto {
  description: string;
  amount: string;
}

export interface ExpenseDto {
  id: string;
  storeId: string;
  /** The bill's date, YYYY-MM-DD. */
  date: string;
  payee: string | null;
  reference: string | null;
  note: string | null;
  /** 'pending' = received, to be paid later; 'paid' = money has left an account. */
  status: "pending" | "paid";
  /** When a pending bill is due, if the bill says. */
  dueDate: string | null;
  paidDate: string | null;
  /** The account it was paid from; null while pending. */
  accountId: string | null;
  /** The bill's one category: every line sits under it. */
  categoryId: string;
  category: string;
  total: string;
  lines: ExpenseLineDto[];
}

interface ExpenseRow {
  id: string;
  store_id: string;
  expense_date: Date;
  payee: string | null;
  reference: string | null;
  note: string | null;
  status: string;
  due_date: Date | null;
  paid_date: Date | null;
  payment_account_id: string | null;
  expense_category_id: string;
  expense_categories: { name: string };
  total: Prisma.Decimal;
  expense_lines: {
    description: string;
    amount: { toString(): string };
  }[];
}

const day = (value: Date) => value.toISOString().slice(0, 10);

export function toExpenseDto(row: ExpenseRow): ExpenseDto {
  return {
    id: row.id,
    storeId: row.store_id,
    date: day(row.expense_date),
    payee: row.payee,
    reference: row.reference,
    note: row.note,
    status: row.status === "pending" ? "pending" : "paid",
    dueDate: row.due_date ? day(row.due_date) : null,
    paidDate: row.paid_date ? day(row.paid_date) : null,
    accountId: row.payment_account_id,
    categoryId: row.expense_category_id,
    category: row.expense_categories.name,
    total: row.total.toString(),
    lines: row.expense_lines.map((line) => ({
      description: line.description,
      amount: line.amount.toString(),
    })),
  };
}

export const EXPENSE_SELECT = {
  id: true,
  store_id: true,
  expense_date: true,
  payee: true,
  reference: true,
  note: true,
  status: true,
  due_date: true,
  paid_date: true,
  payment_account_id: true,
  expense_category_id: true,
  expense_categories: { select: { name: true } },
  total: true,
  expense_lines: {
    orderBy: { position: "asc" },
    select: { description: true, amount: true },
  },
} as const;

/** What every row of the Expenses list has, whichever kind it is. */
interface MoneyOutPayment {
  total: string;
  paidAmount: string;
  owedAmount: string;
  paymentStatus: PaymentStatus;
}

/** A bill in the Expenses list. */
export interface BillRowDto extends ExpenseDto, MoneyOutPayment {
  type: "bill";
}

/** A stock purchase in the Expenses list: enough for its row. Its items and payments are on the purchase. */
export interface PurchaseRowDto extends MoneyOutPayment {
  type: "purchase";
  id: string;
  storeId: string;
  /** The purchase date, YYYY-MM-DD. */
  date: string;
  /** The vendor. */
  payee: string;
  /** The invoice number. */
  reference: string | null;
}

export type ExpenseListItemDto = BillRowDto | PurchaseRowDto;

export function toBillRow(row: ExpenseRow): BillRowDto {
  const paid = row.status === "pending" ? new Prisma.Decimal(0) : row.total;
  return {
    type: "bill",
    ...toExpenseDto(row),
    paidAmount: paid.toString(),
    ...paymentOf(row.total, paid),
  };
}

export const PURCHASE_ROW_SELECT = {
  id: true,
  store_id: true,
  purchase_date: true,
  reference_number: true,
  total_amount: true,
  paid_amount: true,
  suppliers: { select: { name: true } },
} as const;

export function toPurchaseRow(row: {
  id: string;
  store_id: string;
  purchase_date: Date;
  reference_number: string | null;
  total_amount: Prisma.Decimal;
  paid_amount: Prisma.Decimal;
  suppliers: { name: string };
}): PurchaseRowDto {
  return {
    type: "purchase",
    id: row.id,
    storeId: row.store_id,
    date: day(row.purchase_date),
    payee: row.suppliers.name,
    reference: row.reference_number,
    total: row.total_amount.toString(),
    paidAmount: row.paid_amount.toString(),
    ...paymentOf(row.total_amount, row.paid_amount),
  };
}
