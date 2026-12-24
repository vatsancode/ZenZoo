import type { CapabilityActor } from "@zenzoo/types";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { hasPermission } from "../../auth/actor";
import { defineCapability } from "../capability";
import { runInTenantContext, type TenantTx } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { UserFacingError } from "../../shared/errors";
import {
  EXPENSE_SELECT,
  PURCHASE_ROW_SELECT,
  toBillRow,
  toPurchaseRow,
  type ExpenseListItemDto,
} from "../expenses/dto";
import {
  expensesSummaryInTx,
  moneyOutSql,
  type ExpenseFilterInput,
  type ExpensesSummaryDto,
  type MoneyOutScope,
} from "../expenses/expenseFilter";

export const MAX_EXPENSE_PAGE_SIZE = 50;

export interface ListExpensesInput extends ExpenseFilterInput {
  /** 1 for the first page. */
  page?: number;
  /** Rows per page, 1 to 50. Default 10. */
  pageSize?: number;
}

export interface ExpensesPageDto {
  items: ExpenseListItemDto[];
  /** How many bills and purchases match, across every page. */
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
    .describe("Vendor, bill or invoice number, note, item description, category or account name."),
  type: z
    .enum(["bill", "purchase"])
    .optional()
    .describe("bill = running costs such as rent, purchase = stock bought. Both when left out."),
  status: z
    .enum(["pending", "paid"])
    .optional()
    .describe("pending = some or all still to pay, paid = fully paid. Both when left out."),
  from: z.string().optional().describe("Dated on or after this day, YYYY-MM-DD."),
  to: z.string().optional().describe("Dated on or before this day, YYYY-MM-DD."),
  categories: z
    .array(z.string())
    .optional()
    .describe("Category ids, from listExpenseCategories. Leaves out purchases, which have none."),
  accounts: z.array(z.string()).optional().describe("Account ids money was paid from."),
  timeZone: z.string().optional().describe("The shop's time zone, such as Asia/Kolkata."),
};

function wholeNumber(value: unknown, name: string, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1)
    throw new UserFacingError(`"${name}" must be a whole number from 1.`);
  return n;
}

/** One page of bills and purchases, against an open transaction (so it can be tested without committing). */
export async function listExpensesPageInTx(
  tx: TenantTx,
  scope: MoneyOutScope,
  input: ListExpensesInput,
): Promise<ExpensesPageDto> {
  const pageSize = wholeNumber(input.pageSize, "pageSize", 10);
  if (pageSize > MAX_EXPENSE_PAGE_SIZE)
    throw new UserFacingError(`"pageSize" can be at most ${MAX_EXPENSE_PAGE_SIZE}.`);
  const asked = wholeNumber(input.page, "page", 1);
  const matching = moneyOutSql(scope, input);
  const [counted] = await tx.$queryRaw<{ n: number }[]>(
    Prisma.sql`SELECT count(*)::int AS n FROM (${matching}) m`,
  );
  const total = counted?.n ?? 0;
  const page = Math.min(asked, Math.max(1, Math.ceil(total / pageSize)));
  if (total === 0) return { items: [], total, page, pageSize };

  // The database picks which rows are on the page; only those are then read in full. Newest date
  // first; ties by when it was entered, then id, so pages never overlap.
  const keys = await tx.$queryRaw<{ type: "bill" | "purchase"; id: string }[]>(Prisma.sql`
    SELECT m.type, m.id FROM (${matching}) m
     ORDER BY m.day DESC, m.created_at DESC, m.id DESC
     LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`);
  const idsOf = (type: "bill" | "purchase") =>
    keys.filter((key) => key.type === type).map((key) => key.id);
  const tenant_id = scope.tenantId;
  const bills = await tx.expenses.findMany({
    where: { tenant_id, id: { in: idsOf("bill") } },
    select: EXPENSE_SELECT,
  });
  const purchases = await tx.purchases.findMany({
    where: { tenant_id, id: { in: idsOf("purchase") } },
    select: PURCHASE_ROW_SELECT,
  });
  const byId = new Map<string, ExpenseListItemDto>([
    ...bills.map((row) => [row.id, toBillRow(row)] as const),
    ...purchases.map((row) => [row.id, toPurchaseRow(row)] as const),
  ]);
  return { items: keys.flatMap((key) => byId.get(key.id) ?? []), total, page, pageSize };
}

/** Purchases are a separate area of a role: without it, Expenses shows bills only. */
const scopeOf = async (actor: CapabilityActor): Promise<MoneyOutScope> => ({
  tenantId: actor.tenantId,
  seesPurchases: await hasPermission(actor, "purchases:view"),
});

export const listExpenses = defineCapability<ListExpensesInput, ExpensesPageDto>({
  name: "listExpenses",
  kind: "read",
  description:
    "List the money going out at one store: its expenses (type bill) and its ordered and received stock purchases (type purchase), newest first, one page at a time (pageSize up to 50; total says how many match, so ask for the next page while there are more). Each row has its type, date, payee (the vendor), reference, total, paidAmount, owedAmount and paymentStatus (pending, partly_paid or paid). A bill also has its note, due date, paid date, the account it was paid from, its one category (every line of a bill sits under it) and its lines. Open a purchase with getPurchase for its items. Purchases are missing if the person has no access to them. Stock purchases are not running costs: their cost already counts in profit when the stock sells, so never take them off profit. Narrow it with q, type, status, from/to, categories or accounts. For totals use getExpensesSummary instead of adding up pages. Get storeId from listStores. Money amounts are decimal text in rupees.",
  input: z.object({
    ...filterShape,
    page: z.number().int().min(1).optional().describe("1 for the first page."),
    pageSize: z
      .number()
      .int()
      .min(1)
      .max(MAX_EXPENSE_PAGE_SIZE)
      .optional()
      .describe("Rows per page, up to 50. Default 10."),
  }),
  requiredPermission: "expenses:view",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId);
    const scope = await scopeOf(actor);
    return runInTenantContext(actor, (tx) => listExpensesPageInTx(tx, scope, input));
  },
});

export const getExpensesSummary = defineCapability<ExpenseFilterInput, ExpensesSummaryDto>({
  name: "getExpensesSummary",
  kind: "read",
  description:
    "Totals for the bills and stock purchases at one store that match the same filters as listExpenses: paid (on those dated in the period; paidBills and paidPurchases are its two parts), toPay with toPayBills, toPayPurchases and overdueBills (everything unpaid whatever the dates, since money owed shouldn't hide; overdue means a bill due before the shop's today), bills, items and purchases (how many match) and the biggest category by money spent on bills. For running costs only, use paidBills or type bill: stock purchases already count in profit when the stock sells. Get storeId from listStores. Money amounts are decimal text in rupees.",
  input: z.object(filterShape),
  requiredPermission: "expenses:view",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId);
    const scope = await scopeOf(actor);
    return runInTenantContext(actor, (tx) => expensesSummaryInTx(tx, scope, input), {
      timeout: 30_000,
    });
  },
});
