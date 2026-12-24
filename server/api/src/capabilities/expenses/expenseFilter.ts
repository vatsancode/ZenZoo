import { Prisma } from "@prisma/client";
import { UserFacingError } from "../../shared/errors";
import type { TenantTx } from "../../shared/tenantContext";
import { shopDayOf } from "../sales/salesFilter";

/** What the Expenses page (or Claude) narrows the bills and purchases down to. */
export interface ExpenseFilterInput {
  storeId: string;
  /** Vendor, bill or invoice number, note, item description, category or account name. */
  q?: string;
  /** Only bills, or only stock purchases. Both when left out. */
  type?: "bill" | "purchase";
  /** Only what still has money to pay, or only what is fully paid. Both when left out. */
  status?: "pending" | "paid";
  /** Dated on or after this day, YYYY-MM-DD. */
  from?: string;
  /** Dated on or before this day, YYYY-MM-DD. */
  to?: string;
  /** Category ids of bills. Purchases have no category, so any category leaves them out. */
  categories?: string[];
  /** Account ids money was paid from. */
  accounts?: string[];
  /** The shop's time zone, for "overdue" (due before the shop's today). Default UTC. */
  timeZone?: string;
}

/** The filter, plus whether this person may see purchases at all. */
export interface MoneyOutScope {
  tenantId: string;
  seesPurchases: boolean;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function day(value: string | undefined, name: string): string | null {
  if (value === undefined || value === "") return null;
  if (!ISO_DAY.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)))
    throw new UserFacingError(`"${name}" must be a day written YYYY-MM-DD.`);
  return value;
}

function ids(values: string[] | undefined, name: string): Prisma.Sql | null {
  const list = (values ?? []).filter(Boolean);
  if (list.some((id) => !UUID.test(id)))
    throw new UserFacingError(`"${name}" has an id that isn't valid.`);
  return list.length ? Prisma.join(list.map((id) => Prisma.sql`${id}::uuid`)) : null;
}

/**
 * Bills and stock purchases as one set of rows: type, id, day, created_at, total, paid, owed,
 * due_date, category_id and in_range (dated in the period asked for). The list and the tiles both
 * read this, so they can't disagree. Rows outside the period are left out unless `anyDate`: To pay
 * counts them, as money owed shouldn't hide because of the dates picked.
 *
 * A purchase counts once it is ordered or received. Nothing is copied: a purchase is read from
 * purchases, so stock is never recorded as an expense as well.
 */
export function moneyOutSql(
  { tenantId, seesPurchases }: MoneyOutScope,
  input: ExpenseFilterInput,
  { anyDate = false }: { anyDate?: boolean } = {},
): Prisma.Sql {
  if (input.status !== undefined && input.status !== "pending" && input.status !== "paid")
    throw new UserFacingError(`"status" must be pending or paid.`);
  if (input.type !== undefined && input.type !== "bill" && input.type !== "purchase")
    throw new UserFacingError(`"type" must be bill or purchase.`);
  const from = day(input.from, "from");
  const to = day(input.to, "to");
  if (from && to && from > to) throw new UserFacingError("The start date is after the end date.");
  const categories = ids(input.categories, "categories");
  const accounts = ids(input.accounts, "accounts");

  const q = (input.q ?? "").trim();
  // % and _ are wildcards to LIKE, so they are escaped to mean themselves.
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

  const inRange = (column: Prisma.Sql) => {
    const limits = [
      ...(from ? [Prisma.sql`${column} >= ${from}::date`] : []),
      ...(to ? [Prisma.sql`${column} <= ${to}::date`] : []),
    ];
    return limits.length ? Prisma.join(limits, " AND ") : Prisma.sql`true`;
  };
  const and = (conditions: Prisma.Sql[]) => Prisma.join(conditions, " AND ");

  const billDates = inRange(Prisma.sql`e.expense_date`);
  const bills = Prisma.sql`
    SELECT 'bill' AS type, e.id, e.expense_date AS day, e.created_at, e.total,
           CASE WHEN e.status = 'paid' THEN e.total ELSE 0 END AS paid,
           CASE WHEN e.status = 'paid' THEN 0 ELSE e.total END AS owed,
           e.due_date, e.expense_category_id AS category_id, ${billDates} AS in_range
      FROM expenses e
     WHERE ${and([
       Prisma.sql`e.tenant_id = ${tenantId}::uuid AND e.store_id = ${input.storeId}::uuid`,
       ...(input.type === "purchase" ? [Prisma.sql`false`] : []),
       ...(anyDate ? [] : [billDates]),
       ...(input.status ? [Prisma.sql`e.status = ${input.status}`] : []),
       ...(categories ? [Prisma.sql`e.expense_category_id IN (${categories})`] : []),
       ...(accounts ? [Prisma.sql`e.payment_account_id IN (${accounts})`] : []),
       ...(q
         ? [
             Prisma.sql`(e.payee ILIKE ${like} OR e.reference ILIKE ${like} OR e.note ILIKE ${like}
               OR EXISTS (SELECT 1 FROM expense_categories c WHERE c.tenant_id = e.tenant_id
                             AND c.id = e.expense_category_id AND c.name ILIKE ${like})
               OR EXISTS (SELECT 1 FROM payment_accounts a WHERE a.tenant_id = e.tenant_id
                             AND a.id = e.payment_account_id AND a.name ILIKE ${like})
               OR EXISTS (SELECT 1 FROM expense_lines l WHERE l.tenant_id = e.tenant_id
                             AND l.expense_id = e.id AND l.description ILIKE ${like}))`,
           ]
         : []),
     ])}`;
  if (!seesPurchases || input.type === "bill" || categories) return bills;

  const purchaseDates = inRange(Prisma.sql`p.purchase_date`);
  // One purchase can be paid from several accounts: asked about some, count what those paid.
  const paid = accounts
    ? Prisma.sql`(SELECT coalesce(sum(x.amount), 0) FROM purchase_payments x
         WHERE x.tenant_id = p.tenant_id AND x.purchase_id = p.id
           AND x.payment_account_id IN (${accounts}))`
    : Prisma.sql`p.paid_amount`;
  const purchases = Prisma.sql`
    SELECT 'purchase' AS type, p.id, p.purchase_date AS day, p.created_at, p.total_amount AS total,
           ${paid} AS paid, greatest(p.total_amount - p.paid_amount, 0) AS owed,
           NULL::date AS due_date, NULL::uuid AS category_id, ${purchaseDates} AS in_range
      FROM purchases p
     WHERE ${and([
       Prisma.sql`p.tenant_id = ${tenantId}::uuid AND p.store_id = ${input.storeId}::uuid
         AND p.status IN ('ordered', 'received')`,
       ...(anyDate ? [] : [purchaseDates]),
       ...(input.status === "paid" ? [Prisma.sql`p.paid_amount >= p.total_amount`] : []),
       ...(input.status === "pending" ? [Prisma.sql`p.paid_amount < p.total_amount`] : []),
       ...(accounts
         ? [
             Prisma.sql`EXISTS (SELECT 1 FROM purchase_payments x WHERE x.tenant_id = p.tenant_id
               AND x.purchase_id = p.id AND x.payment_account_id IN (${accounts}))`,
           ]
         : []),
       ...(q
         ? [
             Prisma.sql`(p.reference_number ILIKE ${like}
               OR EXISTS (SELECT 1 FROM suppliers s WHERE s.tenant_id = p.tenant_id
                             AND s.id = p.supplier_id AND s.name ILIKE ${like})
               OR EXISTS (SELECT 1 FROM purchase_payments x
                             JOIN payment_accounts a ON a.tenant_id = x.tenant_id
                                                    AND a.id = x.payment_account_id
                            WHERE x.tenant_id = p.tenant_id AND x.purchase_id = p.id
                              AND a.name ILIKE ${like}))`,
           ]
         : []),
     ])}`;
  return Prisma.sql`${bills} UNION ALL ${purchases}`;
}

/** The tiles above the Expenses list. Money is decimal text in rupees. */
export interface ExpensesSummaryDto {
  /** Paid on the bills and purchases dated in the period: paidBills + paidPurchases. */
  paid: string;
  paidBills: string;
  paidPurchases: string;
  /** Everything unpaid, whatever the dates; the other filters still apply. */
  toPay: string;
  toPayBills: number;
  toPayPurchases: number;
  /** Unpaid bills whose due date is before the shop's today. Purchases have no due date. */
  overdueBills: number;
  /** Bills that match, the items on them, and purchases that match. */
  bills: number;
  items: number;
  purchases: number;
  /** The category with the most spent across matching bills; null when there are none. */
  biggestCategory: { id: string; name: string; spent: string } | null;
}

/** The tiles, worked out by the database over every matching bill and purchase. */
export async function expensesSummaryInTx(
  tx: TenantTx,
  scope: MoneyOutScope,
  input: ExpenseFilterInput,
  now = new Date(),
): Promise<ExpensesSummaryDto> {
  const today = shopDayOf(input.timeZone || "UTC")(now);
  const inPeriod = moneyOutSql(scope, input);

  const totals = await tx.$queryRaw<
    {
      type: "bill" | "purchase";
      found: number;
      paid: Prisma.Decimal;
      owed: Prisma.Decimal;
      unpaid: number;
      overdue: number;
    }[]
  >(Prisma.sql`
    SELECT m.type, count(*) FILTER (WHERE m.in_range)::int AS found,
           coalesce(sum(m.paid) FILTER (WHERE m.in_range), 0) AS paid,
           coalesce(sum(m.owed), 0) AS owed,
           count(*) FILTER (WHERE m.owed > 0)::int AS unpaid,
           count(*) FILTER (WHERE m.owed > 0 AND m.due_date < ${today}::date)::int AS overdue
      FROM (${moneyOutSql(scope, input, { anyDate: true })}) m
     GROUP BY m.type`);
  const [lines] = await tx.$queryRaw<{ n: number }[]>(Prisma.sql`
    SELECT count(*)::int AS n
      FROM (${inPeriod}) m
      JOIN expense_lines l ON l.tenant_id = ${scope.tenantId}::uuid AND l.expense_id = m.id
     WHERE m.type = 'bill'`);
  const [top] = await tx.$queryRaw<{ id: string; name: string; spent: Prisma.Decimal }[]>(
    Prisma.sql`
    SELECT c.id, c.name, sum(m.total) AS spent
      FROM (${inPeriod}) m
      JOIN expense_categories c ON c.tenant_id = ${scope.tenantId}::uuid AND c.id = m.category_id
     GROUP BY c.id, c.name
     ORDER BY spent DESC, c.name
     LIMIT 1`,
  );

  const zero = new Prisma.Decimal(0);
  const bills = totals.find((row) => row.type === "bill");
  const purchases = totals.find((row) => row.type === "purchase");
  const paidBills = bills?.paid ?? zero;
  const paidPurchases = purchases?.paid ?? zero;
  return {
    paid: paidBills.plus(paidPurchases).toString(),
    paidBills: paidBills.toString(),
    paidPurchases: paidPurchases.toString(),
    toPay: (bills?.owed ?? zero).plus(purchases?.owed ?? zero).toString(),
    toPayBills: bills?.unpaid ?? 0,
    toPayPurchases: purchases?.unpaid ?? 0,
    overdueBills: bills?.overdue ?? 0,
    bills: bills?.found ?? 0,
    items: lines?.n ?? 0,
    purchases: purchases?.found ?? 0,
    biggestCategory: top ? { id: top.id, name: top.name, spent: top.spent.toString() } : null,
  };
}
