import type { CapabilityActor } from "@zenzoo/types";
import { z } from "zod";
import { defineCapability } from "../capability";
import { runInTenantContext, type TenantTx } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { UserFacingError } from "../../shared/errors";
import { EXPENSE_SELECT, toExpenseDto, type ExpenseDto } from "../expenses/dto";
import {
  EXPENSES_ORDER,
  expensesSummaryInTx,
  expensesWhere,
  type ExpenseFilterInput,
  type ExpensesSummaryDto,
} from "../expenses/expenseFilter";

export const MAX_EXPENSE_PAGE_SIZE = 50;

export interface ListExpensesInput extends ExpenseFilterInput {
  /** 1 for the first page. */
  page?: number;
  /** Bills per page, 1 to 50. Default 10. */
  pageSize?: number;
}

export interface ExpensesPageDto {
  items: ExpenseDto[];
  /** How many bills match, across every page. */
  total: number;
  /** The page sent: asking past the last page gets the last one. */
  page: number;
  pageSize: number;
}

const filterShape = {
  storeId: z.string().describe("The store's id, from listStores."),
  q: z
    .string()
    .optional()
    .describe("Vendor, bill number, note, item description, category or account name."),
  status: z
    .enum(["pending", "paid"])
    .optional()
    .describe("pending = still to pay, paid = money has left an account. Both when left out."),
  from: z.string().optional().describe("Bill dated on or after this day, YYYY-MM-DD."),
  to: z.string().optional().describe("Bill dated on or before this day, YYYY-MM-DD."),
  categories: z.array(z.string()).optional().describe("Category ids, from listExpenseCategories."),
  accounts: z.array(z.string()).optional().describe("Account ids the bill was paid from."),
  timeZone: z.string().optional().describe("The shop's time zone, such as Asia/Kolkata."),
};

function wholeNumber(value: unknown, name: string, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1)
    throw new UserFacingError(`"${name}" must be a whole number from 1.`);
  return n;
}

/** One page of bills, against an open transaction (so it can be tested without committing). */
export async function listExpensesPageInTx(
  tx: TenantTx,
  actor: CapabilityActor,
  input: ListExpensesInput,
): Promise<ExpensesPageDto> {
  const pageSize = wholeNumber(input.pageSize, "pageSize", 10);
  if (pageSize > MAX_EXPENSE_PAGE_SIZE)
    throw new UserFacingError(`"pageSize" can be at most ${MAX_EXPENSE_PAGE_SIZE}.`);
  const asked = wholeNumber(input.page, "page", 1);
  const where = expensesWhere(actor.tenantId, input);
  const total = await tx.expenses.count({ where });
  const page = Math.min(asked, Math.max(1, Math.ceil(total / pageSize)));
  const rows =
    total === 0
      ? []
      : await tx.expenses.findMany({
          where,
          orderBy: EXPENSES_ORDER,
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: EXPENSE_SELECT,
        });
  return { items: rows.map(toExpenseDto), total, page, pageSize };
}

export const listExpenses = defineCapability<ListExpensesInput, ExpensesPageDto>({
  name: "listExpenses",
  kind: "read",
  description:
    "List the expenses (bills) at one store, newest first, one page at a time (pageSize up to 50; total says how many match, so ask for the next page while there are more). Each bill has its date, payee, reference, note, status (pending means to be paid later, paid means money has left an account), due date, paid date, the account it was paid from, its one category (every line of a bill sits under it), its total and its lines. Narrow it with q, status, from/to (the bill's date), categories or accounts. For totals use getExpensesSummary instead of adding up pages. Get storeId from listStores. Money amounts are decimal text in rupees.",
  input: z.object({
    ...filterShape,
    page: z.number().int().min(1).optional().describe("1 for the first page."),
    pageSize: z
      .number()
      .int()
      .min(1)
      .max(MAX_EXPENSE_PAGE_SIZE)
      .optional()
      .describe("Bills per page, up to 50. Default 10."),
  }),
  requiredPermission: "expenses:view",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId);
    return runInTenantContext(actor, (tx) => listExpensesPageInTx(tx, actor, input));
  },
});

export const getExpensesSummary = defineCapability<ExpenseFilterInput, ExpensesSummaryDto>({
  name: "getExpensesSummary",
  kind: "read",
  description:
    "Totals for the expenses at one store that match the same filters as listExpenses: paid (paid bills dated in the period), toPay with toPayBills and overdueBills (every unpaid bill whatever the dates, since money owed shouldn't hide; overdue means due before the shop's today), bills and items (how many match) and the biggest category by money spent. Get storeId from listStores. Money amounts are decimal text in rupees.",
  input: z.object(filterShape),
  requiredPermission: "expenses:view",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId);
    return runInTenantContext(actor, (tx) => expensesSummaryInTx(tx, actor.tenantId, input), {
      timeout: 30_000,
    });
  },
});
