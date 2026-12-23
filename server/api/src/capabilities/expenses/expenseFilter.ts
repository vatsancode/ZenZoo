import type { Prisma } from "@prisma/client";
import { UserFacingError } from "../../shared/errors";
import type { TenantTx } from "../../shared/tenantContext";
import { shopDayOf } from "../sales/salesFilter";

/** What the Expenses page (or Claude) narrows the bills down to. */
export interface ExpenseFilterInput {
  storeId: string;
  /** Vendor, bill number, note, item description, category or account name. */
  q?: string;
  /** Only bills to pay later, or only paid ones. Both when left out. */
  status?: "pending" | "paid";
  /** Bill dated on or after this day, YYYY-MM-DD. */
  from?: string;
  /** Bill dated on or before this day, YYYY-MM-DD. */
  to?: string;
  /** Category ids; a bill matches when its one category is one of them. */
  categories?: string[];
  /** Account ids a bill was paid from. */
  accounts?: string[];
  /** The shop's time zone, for "overdue" (due before the shop's today). Default UTC. */
  timeZone?: string;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function day(value: string | undefined, name: string): Date | null {
  if (value === undefined || value === "") return null;
  if (!ISO_DAY.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)))
    throw new UserFacingError(`"${name}" must be a day written YYYY-MM-DD.`);
  return new Date(`${value}T00:00:00.000Z`);
}

/**
 * Checks the filter and returns the Prisma `where` for the bills it means. `anyDate` leaves the
 * dates out, for To pay: money owed shouldn't hide because of the dates picked.
 */
export function expensesWhere(
  tenantId: string,
  input: ExpenseFilterInput,
  { anyDate = false }: { anyDate?: boolean } = {},
): Prisma.expensesWhereInput {
  if (input.status !== undefined && input.status !== "pending" && input.status !== "paid")
    throw new UserFacingError(`"status" must be pending or paid.`);
  const from = day(input.from, "from");
  const to = day(input.to, "to");
  if (from && to && from > to) throw new UserFacingError("The start date is after the end date.");

  const q = (input.q ?? "").trim();
  // Prisma passes % and _ through to LIKE as wildcards, so they are escaped to mean themselves.
  const has = { contains: q.replace(/[\\%_]/g, (c) => `\\${c}`), mode: "insensitive" as const };
  const categories = (input.categories ?? []).filter(Boolean);
  const accounts = (input.accounts ?? []).filter(Boolean);

  return {
    tenant_id: tenantId,
    store_id: input.storeId,
    ...(input.status ? { status: input.status } : {}),
    ...(!anyDate && (from || to)
      ? { expense_date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
      : {}),
    ...(categories.length ? { expense_category_id: { in: categories } } : {}),
    ...(accounts.length ? { payment_account_id: { in: accounts } } : {}),
    ...(q
      ? {
          OR: [
            { payee: has },
            { reference: has },
            { note: has },
            { expense_categories: { name: has } },
            { payment_accounts: { name: has } },
            { expense_lines: { some: { description: has } } },
          ],
        }
      : {}),
  };
}

/** Newest bill first; ties by when it was entered, then id, so pages never overlap. */
export const EXPENSES_ORDER = [
  { expense_date: "desc" as const },
  { created_at: "desc" as const },
  { id: "desc" as const },
];

/** The tiles above the Expenses list. Money is decimal text in rupees. */
export interface ExpensesSummaryDto {
  /** Paid bills dated in the period. */
  paid: string;
  /** Every unpaid bill, whatever the dates; the other filters still apply. */
  toPay: string;
  toPayBills: number;
  /** Unpaid bills whose due date is before the shop's today. */
  overdueBills: number;
  /** Bills that match, and the items on them. */
  bills: number;
  items: number;
  /** The category with the most spent across matching bills; null when there are none. */
  biggestCategory: { id: string; name: string; spent: string } | null;
}

const money = (value: { toString(): string } | null | undefined) =>
  value ? value.toString() : "0";

/** The tiles, worked out by the database over every matching bill. */
export async function expensesSummaryInTx(
  tx: TenantTx,
  tenantId: string,
  input: ExpenseFilterInput,
  now = new Date(),
): Promise<ExpensesSummaryDto> {
  const where = expensesWhere(tenantId, input);
  const today = shopDayOf(input.timeZone || "UTC")(now);
  // Asking for paid bills only means nothing is to pay, and the reverse.
  const owedWhere: Prisma.expensesWhereInput =
    input.status === "paid"
      ? { id: { in: [] } }
      : { ...expensesWhere(tenantId, input, { anyDate: true }), status: "pending" };
  const paidWhere: Prisma.expensesWhereInput =
    input.status === "pending" ? { id: { in: [] } } : { ...where, status: "paid" };

  const [paid, owed, overdueBills, bills, items, byCategory] = await Promise.all([
    tx.expenses.aggregate({ where: paidWhere, _sum: { total: true } }),
    tx.expenses.aggregate({ where: owedWhere, _sum: { total: true }, _count: { _all: true } }),
    tx.expenses.count({
      where: { ...owedWhere, due_date: { lt: new Date(`${today}T00:00:00.000Z`) } },
    }),
    tx.expenses.count({ where }),
    tx.expense_lines.count({ where: { tenant_id: tenantId, expenses: where } }),
    tx.expenses.groupBy({
      by: ["expense_category_id"],
      where,
      _sum: { total: true },
      orderBy: { _sum: { total: "desc" } },
      take: 1,
    }),
  ]);

  const top = byCategory[0];
  const topName = top
    ? await tx.expense_categories.findFirst({
        where: { tenant_id: tenantId, id: top.expense_category_id },
        select: { name: true },
      })
    : null;

  return {
    paid: money(paid._sum.total),
    toPay: money(owed._sum.total),
    toPayBills: owed._count._all,
    overdueBills,
    bills,
    items,
    biggestCategory:
      top && topName
        ? { id: top.expense_category_id, name: topName.name, spent: money(top._sum.total) }
        : null,
  };
}
