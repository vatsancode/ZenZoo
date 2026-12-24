import { UserFacingError } from "../../shared/errors";
import { z } from "zod";
import { defineCapability } from "../capability";
import { loadSalesFacts } from "../dashboard/salesFacts";
import { shopDayOf } from "../sales/salesFilter";
import { runInTenantContext, type TenantTx } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import {
  categoryBreakdown,
  dailySeries,
  dailySpending,
  LOW_STOCK_AT,
  lowStock,
  previousRange,
  PURCHASES_LABEL,
  rangeDays,
  round,
  spendingByCategory,
  topProducts,
  totalsFor,
  type CategoryRow,
  type DashboardExpense,
  type DateRange,
  type DayPoint,
  type LowStockItem,
  type SpendingRow,
  type TopProduct,
  type Totals,
} from "../dashboard/metrics";
import { toScope, usableByStore, type PaymentScope } from "../payments/scope";
import { toQuantity } from "../../shared/quantity";

export interface GetDashboardInput {
  storeId: string;
  /** Shop days, YYYY-MM-DD, both included. */
  from: string;
  to: string;
  /** The shop's time zone (an IANA name like Asia/Kolkata), so a sale lands on the day the shop saw it. Defaults to UTC. */
  timeZone?: string;
}

export interface DashboardDto {
  range: DateRange;
  previousRange: DateRange;
  totals: Totals;
  /** The same figures for the stretch of equal length just before, to compare against. */
  previous: Totals;
  series: DayPoint[];
  /** The same daily figures for the stretch just before, day for day, to lay over `series`. */
  previousSeries: DayPoint[];
  /** Spending day by day, shaped like `series`: `revenue` is the amount spent on bills and stock purchases, `orders` how many. */
  spendingSeries: DayPoint[];
  /** The same for the stretch just before, day for day. */
  previousSpendingSeries: DayPoint[];
  categories: CategoryRow[];
  topProducts: TopProduct[];
  spending: SpendingRow[];
  /** Bills and stock purchases in the range - tells "no expenses" apart from "nothing to show". */
  expenseCount: number;
  lowStock: LowStockItem[];
  /** The quantity at or under which a variant is listed as running low. */
  lowStockAt: number;
  /** What customers owe the shop right now, from their account ledgers. */
  toCollect: number;
  /** What is still unpaid on placed and received purchases. */
  owedToVendors: number;
  /** Every account this store can use; "global" ones belong to the whole business, so each store shows the same balance. */
  accounts: { id: string; name: string; scope: PaymentScope; balance: number }[];
  recentSales: {
    id: string;
    number: string | null;
    customerName: string | null;
    day: string;
    total: number;
  }[];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 366;

function validDay(value: string, name: string) {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (
    !DAY.test(value) ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  ) {
    throw new UserFacingError(`"${name}" must be a date like 2026-10-15.`);
  }
}

const num = (value: { toNumber(): number }) => value.toNumber();

/**
 * Everything the dashboard shows, worked out here from the shop's own records - so the screen
 * needs "dashboard:view" and nothing else, rather than borrowing Sales, Expenses, Stocks,
 * Purchases, Customers and Settings one by one. What each figure means lives in
 * ../dashboard/metrics; this only fetches the facts those functions need.
 *
 * Sales and expenses are read for the range and the stretch before it (for the comparison).
 */
export const getDashboard = defineCapability<GetDashboardInput, DashboardDto>({
  name: "getDashboard",
  kind: "read",
  description:
    "A summary of how one store is doing between two days: revenue, number of orders, profit, expenses (bills only), stock purchases and net (profit less expenses; purchases are left out because stock's cost already comes off profit when it sells) for the range, the same figures for the equal stretch just before it, a daily revenue series, sales by main category (subcategories counted in the category above them), top products, spending by category (bills, with stock purchases as one category), items running low on stock (at 10 units or fewer, with name and quantity), what customers owe the shop, what the shop owes vendors, account balances (scope 'global' is a business-wide account that every store shows, so never add it up across stores) and the most recent sales. Categories and top products are what was kept after discounts and refunds, GST included, so categories add up to revenue. Get storeId from listStores. from and to are shop days (YYYY-MM-DD, both included, at most 366 days apart): for today pass today's date as both. Pass timeZone as the shop's time zone, such as Asia/Kolkata, or days are worked out in UTC. All money figures here are plain numbers in rupees.",
  input: z.object({
    storeId: z.string().describe("The store's id, from listStores."),
    from: z.string().describe("First day, YYYY-MM-DD."),
    to: z.string().describe("Last day, YYYY-MM-DD (included)."),
    timeZone: z.string().optional().describe("The shop's time zone, such as Asia/Kolkata."),
  }),
  requiredPermission: "dashboard:view",
  async handler(actor, input) {
    validDay(input.from, "from");
    validDay(input.to, "to");
    if (input.from > input.to) throw new UserFacingError("The start date is after the end date.");
    const range: DateRange = { from: input.from, to: input.to };
    if (rangeDays(range) > MAX_DAYS) throw new UserFacingError(`Pick ${MAX_DAYS} days or fewer.`);
    const before = previousRange(range);
    const timeZone = input.timeZone ?? "UTC";
    const dayOf = shopDayOf(timeZone);
    await assertStoreAccess(actor, input.storeId);

    const load = async (tx: TenantTx): Promise<DashboardDto> => {
      const tenant_id = actor.tenantId;
      const store_id = input.storeId;

      const shop = { tenantId: tenant_id, storeId: store_id, timeZone };
      const { sales, lines } = await loadSalesFacts(tx, shop, before, range);

      const expenseRows = await tx.expenses.findMany({
        where: {
          tenant_id,
          store_id,
          expense_date: {
            gte: new Date(`${before.from}T00:00:00.000Z`),
            lte: new Date(`${range.to}T00:00:00.000Z`),
          },
        },
        select: {
          expense_date: true,
          total: true,
          expense_categories: { select: { name: true } },
        },
      });
      const expenses: DashboardExpense[] = expenseRows.map((expense) => ({
        day: expense.expense_date.toISOString().slice(0, 10),
        total: num(expense.total),
        // A bill has one category, so the whole bill counts under it.
        lines: [{ category: expense.expense_categories.name, amount: num(expense.total) }],
      }));

      // Stock bought, by purchase date, whether or not it is paid yet - as bills count. Drafts and
      // cancelled orders bought nothing.
      const purchaseRows = await tx.purchases.findMany({
        where: {
          tenant_id,
          store_id,
          status: { in: ["ordered", "received"] },
          purchase_date: {
            gte: new Date(`${before.from}T00:00:00.000Z`),
            lte: new Date(`${range.to}T00:00:00.000Z`),
          },
        },
        select: { purchase_date: true, total_amount: true },
      });
      const purchases: DashboardExpense[] = purchaseRows.map((purchase) => ({
        day: purchase.purchase_date.toISOString().slice(0, 10),
        total: num(purchase.total_amount),
        lines: [{ category: PURCHASES_LABEL, amount: num(purchase.total_amount) }],
      }));
      const spent = [...expenses, ...purchases];

      // Stock on hand per variant, as listStockPage adds it up (a variant with no batches has none).
      const [products, onHandRows] = await Promise.all([
        tx.sellables.findMany({
          where: { tenant_id, store_id, kind: "product", status: "active" },
          select: {
            name: true,
            variants: {
              where: { status: "active" },
              select: { id: true, name: true, sku: true },
            },
          },
        }),
        tx.inventory_batches.groupBy({
          by: ["variant_id"],
          where: { tenant_id, store_id },
          _sum: { available_quantity: true },
        }),
      ]);
      const onHand = new Map(
        onHandRows.map((row) => [row.variant_id, toQuantity(row._sum.available_quantity)]),
      );
      const stockItems: LowStockItem[] = products.flatMap((product) =>
        product.variants.map((variant) => ({
          name: variant.name === product.name ? product.name : `${product.name} - ${variant.name}`,
          sku: variant.sku ?? "",
          quantity: onHand.get(variant.id) ?? 0,
        })),
      );

      // What customers owe: the positive balances in their append-only ledgers.
      const ledger = await tx.customer_credit_ledger.groupBy({
        by: ["customer_id"],
        where: { tenant_id },
        _sum: { amount: true },
      });
      const toCollect = round(
        ledger.reduce((sum, row) => {
          const balance = row._sum.amount ? Number(row._sum.amount.toString()) : 0;
          return balance > 0 ? sum + balance : sum;
        }, 0),
      );

      const openPurchases = await tx.purchases.findMany({
        where: { tenant_id, store_id, status: { in: ["ordered", "received"] } },
        select: { total_amount: true, purchase_payments: { select: { amount: true } } },
      });
      const owedToVendors = round(
        openPurchases.reduce((sum, purchase) => {
          const paid = purchase.purchase_payments.reduce(
            (paidSum, p) => paidSum + num(p.amount),
            0,
          );
          return sum + Math.max(num(purchase.total_amount) - paid, 0);
        }, 0),
      );

      const accountRows = await tx.payment_accounts.findMany({
        where: { tenant_id, ...usableByStore(store_id) },
        orderBy: { created_at: "asc" },
        select: { id: true, name: true, scope: true, balance: true },
      });

      const recent = await tx.sales.findMany({
        where: { tenant_id, store_id, status: "completed" },
        orderBy: [{ sold_at: "desc" }, { id: "desc" }],
        take: 5,
        select: {
          id: true,
          sale_number: true,
          sold_at: true,
          total_amount: true,
          customers: { select: { name: true } },
        },
      });

      return {
        range,
        previousRange: before,
        totals: totalsFor(sales, expenses, range, purchases),
        previous: totalsFor(sales, expenses, before, purchases),
        series: dailySeries(sales, range),
        previousSeries: dailySeries(sales, before),
        spendingSeries: dailySpending(
          spent.filter((e) => e.day >= range.from && e.day <= range.to),
          range,
        ),
        previousSpendingSeries: dailySpending(
          spent.filter((e) => e.day >= before.from && e.day <= before.to),
          before,
        ),
        categories: categoryBreakdown(lines),
        topProducts: topProducts(lines),
        spending: spendingByCategory(spent, range),
        expenseCount: spent.filter((e) => e.day >= range.from && e.day <= range.to).length,
        lowStock: lowStock(stockItems),
        lowStockAt: LOW_STOCK_AT,
        toCollect,
        owedToVendors,
        accounts: accountRows.map((row) => ({
          id: row.id,
          name: row.name,
          scope: toScope(row.scope),
          balance: num(row.balance),
        })),
        recentSales: recent.map((sale) => ({
          id: sale.id,
          number: sale.sale_number,
          customerName: sale.customers?.name ?? null,
          day: dayOf(sale.sold_at),
          total: num(sale.total_amount),
        })),
      };
    };
    // A full year of a busy shop takes a couple of seconds; leave room for a slower server.
    return runInTenantContext(actor, load, { timeout: 15_000 });
  },
});
