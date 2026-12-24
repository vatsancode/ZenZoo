import { toPaise } from "@zenzoo/pricing";
import { UserFacingError } from "../../shared/errors";
import { addQuantities } from "../../shared/quantity";
import type { SaleDto } from "./dto";

/**
 * What the Sales list can be narrowed by. The paged list and its totals read the same filter
 * through salesWhere, so the rows and the figures above them always mean the same sales.
 */
export interface SalesFilterInput {
  storeId: string;
  /** Only this customer's sales. */
  customerId?: string;
  /** Invoice number, customer name, or an item's name or code. */
  q?: string;
  /** Sold on or after this shop day (YYYY-MM-DD). */
  from?: string;
  /** Sold on or before this shop day (YYYY-MM-DD). */
  to?: string;
  /** Paid at least partly by one of these method codes (CASH, UPI, STORE_CREDIT, ON_ACCOUNT...). */
  methods?: string[];
  /** Money received into one of these accounts. */
  accounts?: string[];
  /** Sales with an item from one of these main categories or their subcategories, by the main one's name, as the dashboard groups them. */
  categories?: string[];
  /** Cancelled sales too: the Sales list shows them struck out. */
  includeVoided?: boolean;
  /** The shop's time zone (an IANA name like Asia/Kolkata), for what "a day" means. Defaults to UTC. */
  timeZone?: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** What the screens call a sale with no customer; searching for it finds walk-ins. */
const WALK_IN = "walk-in customer";

/** Minutes the zone is ahead of UTC at that moment (330 for Asia/Kolkata). */
function zoneOffsetMinutes(timeZone: string, at: Date): number {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    throw new UserFacingError(`"${timeZone}" isn't a time zone I know.`);
  }
  const part = (type: string) =>
    Number(formatter.formatToParts(at).find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
    part("second"),
  );
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60_000);
}

/** The moment a shop day starts (its midnight) in `timeZone`. */
export function shopDayStart(day: string, timeZone: string): Date {
  const midnightUtc = Date.parse(`${day}T00:00:00.000Z`);
  // Twice, so a day whose offset differs from the moment guessed (a clock change) still lands right.
  let guess = midnightUtc - zoneOffsetMinutes(timeZone, new Date(midnightUtc)) * 60_000;
  guess = midnightUtc - zoneOffsetMinutes(timeZone, new Date(guess)) * 60_000;
  return new Date(guess);
}

/** The shop day (YYYY-MM-DD) a moment falls on in `timeZone`. */
export function shopDayOf(timeZone: string): (at: Date) => string {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  } catch {
    throw new UserFacingError(`"${timeZone}" isn't a time zone I know.`);
  }
  return (at) => formatter.format(at);
}

/** The next calendar day after `day` (YYYY-MM-DD). */
function nextDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + 86_400_000).toISOString().slice(0, 10);
}

/** Checks the filter and returns the Prisma `where` for the sales it means. */
export function salesWhere(tenantId: string, input: SalesFilterInput) {
  for (const [name, value] of [
    ["from", input.from],
    ["to", input.to],
  ] as const) {
    if (value !== undefined && (!DAY.test(value) || Number.isNaN(Date.parse(value))))
      throw new UserFacingError(`"${name}" must be a date like 2026-10-15.`);
  }
  if (input.from && input.to && input.from > input.to)
    throw new UserFacingError("The start date is after the end date.");
  const timeZone = input.timeZone || "UTC";
  const q = (input.q ?? "").trim();
  const methods = (input.methods ?? []).filter((m) => m !== "");
  const accounts = (input.accounts ?? []).filter((a) => a !== "");

  const categories = (input.categories ?? []).filter((name) => name !== "");

  const and: object[] = [];
  if (q) {
    // Prisma passes % and _ through to LIKE as wildcards, so they are escaped to mean themselves.
    const has = { contains: q.replace(/[\\%_]/g, (c) => `\\${c}`), mode: "insensitive" as const };
    and.push({
      OR: [
        { sale_number: has },
        { customers: { is: { name: has } } },
        ...(WALK_IN.includes(q.toLowerCase()) ? [{ customer_id: null }] : []),
        {
          sale_items: {
            some: {
              variants: {
                is: { OR: [{ name: has }, { sku: has }, { sellables: { is: { name: has } } }] },
              },
            },
          },
        },
      ],
    });
  }
  // Store credit and "on account" are kept as payments with their own codes, so one test covers all.
  if (methods.length > 0)
    and.push({ sale_payments: { some: { payment_methods: { is: { code: { in: methods } } } } } });
  if (accounts.length > 0)
    and.push({ sale_payments: { some: { payment_account_id: { in: accounts } } } });
  if (categories.length > 0)
    and.push({
      sale_items: {
        some: {
          variants: {
            is: {
              sellables: {
                is: {
                  categories: {
                    is: {
                      OR: [
                        { parent_id: null, name: { in: categories } },
                        { parent: { is: { name: { in: categories } } } },
                      ],
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

  return {
    tenant_id: tenantId,
    store_id: input.storeId,
    ...(input.customerId ? { customer_id: input.customerId } : {}),
    status: input.includeVoided ? { in: ["completed", "voided"] } : "completed",
    ...(input.from || input.to
      ? {
          sold_at: {
            ...(input.from ? { gte: shopDayStart(input.from, timeZone) } : {}),
            // Up to the start of the day after "to".
            ...(input.to ? { lt: shopDayStart(nextDay(input.to), timeZone) } : {}),
          },
        }
      : {}),
    ...(and.length > 0 ? { AND: and } : {}),
  };
}

/** Newest first; sales made at the same moment keep one order, so no row moves between pages. */
export const SALES_ORDER = [{ sold_at: "desc" as const }, { id: "desc" as const }];

export interface SalesSummaryDto {
  /** Every matching sale, cancelled ones included (they are listed, struck out). */
  count: number;
  /** Taken after discounts, less refunds. Rupees as decimal text, like "250.00". */
  revenue: string;
  refunds: string;
  discounts: string;
  /** Revenue less GST kept and the cost of goods that stayed sold. */
  profit: string;
  /** Units sold, before returns. */
  units: number;
}

/** A running total over sales, the same sums the Sales screen shows. Cancelled sales count for nothing. */
export class SalesSummer {
  private count = 0;
  private revenue = 0;
  private refunds = 0;
  private discounts = 0;
  private profit = 0;
  private units = 0;

  add(sale: SaleDto): void {
    this.count += 1;
    if (sale.status === "voided") return;
    const refund = sale.returns.reduce((sum, ret) => sum + toPaise(ret.refundAmount), 0);
    const refundTax = sale.returns.reduce((sum, ret) => sum + toPaise(ret.refundTax), 0);
    const total = toPaise(sale.total);
    // Cost of what stayed sold: each line's cost less the cost that came back with its returns.
    const cost = sale.lines.reduce(
      (sum, line) => sum + toPaise(line.cost) - toPaise(line.returnedCost),
      0,
    );
    this.revenue += total - refund;
    this.refunds += refund;
    this.discounts += toPaise(sale.discount);
    // GST belongs to the government, so it is not the shop's to profit from.
    this.profit += Math.round(total - refund - (toPaise(sale.tax) - refundTax) - cost);
    for (const line of sale.lines) this.units = addQuantities(this.units, line.quantity);
  }

  result(): SalesSummaryDto {
    const rupees = (paise: number) => (paise / 100).toFixed(2);
    return {
      count: this.count,
      revenue: rupees(this.revenue),
      refunds: rupees(this.refunds),
      discounts: rupees(this.discounts),
      profit: rupees(this.profit),
      units: this.units,
    };
  }
}
