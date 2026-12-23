import type { SaleDto } from "../sales/dto";

const STORE_CREDIT = "STORE_CREDIT";
const ON_ACCOUNT = "ON_ACCOUNT";
const round = (value: number) => Math.round(value * 100) / 100;

export interface CustomerCreditEntryDto {
  /** When it happened (ISO); the screen turns it into the shop's day. */
  at: string;
  kind: "issued" | "used";
  /** The return number for credit issued, the invoice number for credit used. */
  reference: string;
  detail: string;
  /** Signed rupees: positive when credit is added, negative when it is spent. */
  amount: number;
}

export interface CustomerOwedEntryDto {
  at: string;
  /** The invoice left (partly) on account. */
  reference: string;
  amount: number;
}

export interface CustomerPreferencesDto {
  categories: { name: string; spend: number; share: number }[];
  items: { name: string; units: number }[];
  methods: { code: string; count: number; share: number }[];
  discountPercent: number;
}

export interface CustomerSalesInsightsDto {
  /** How many sales they have made here. */
  count: number;
  /** When they last bought (ISO), or null. */
  lastPurchaseAt: string | null;
  /** Store credit from returns and spent on sales, newest first. */
  credit: CustomerCreditEntryDto[];
  /** Sales left on account, newest first (payments received later are listed separately). */
  owed: CustomerOwedEntryDto[];
  preferences: CustomerPreferencesDto;
}

/**
 * What a customer's page shows from their sales - store credit, what they left on account, and
 * what they tend to buy - added up over every sale, newest first, fed in batches.
 */
export class CustomerInsightsBuilder {
  private credit: CustomerCreditEntryDto[] = [];
  private owed: CustomerOwedEntryDto[] = [];
  private spendByCategory = new Map<string, number>();
  private unitsByItem = new Map<string, number>();
  private salesByMethod = new Map<string, number>();
  private discounts = 0;
  private subtotal = 0;
  private sales = 0;
  private lastPurchaseAt: string | null = null;

  add(sale: SaleDto): void {
    const number = sale.number ?? "";
    const paidBy = (code: string) =>
      round(
        sale.payments
          .filter((payment) => payment.paymentMethodCode === code)
          .reduce((sum, payment) => sum + Number(payment.amount), 0),
      );
    const creditUsed = paidBy(STORE_CREDIT);
    const due = paidBy(ON_ACCOUNT);

    for (const ret of sale.returns) {
      if (ret.refundMode !== "credit") continue;
      this.credit.push({
        at: ret.createdAt,
        kind: "issued",
        reference: ret.number ?? "",
        detail: `${ret.reason ?? ""} · sale ${number}`,
        amount: Number(ret.refundAmount),
      });
    }
    if (creditUsed > 0)
      this.credit.push({
        at: sale.soldAt,
        kind: "used",
        reference: number,
        detail: "Spent on a purchase",
        amount: -creditUsed,
      });
    if (due > 0) this.owed.push({ at: sale.soldAt, reference: number, amount: due });

    // Preferences: the same sums the page used to make in the browser.
    this.sales += 1;
    if (this.lastPurchaseAt === null || sale.soldAt > this.lastPurchaseAt)
      this.lastPurchaseAt = sale.soldAt;
    const methods = new Set(
      sale.payments
        .map((payment) => payment.paymentMethodCode)
        .filter((code) => code !== STORE_CREDIT && code !== ON_ACCOUNT),
    );
    if (creditUsed > 0) methods.add(STORE_CREDIT);
    if (due > 0) methods.add(ON_ACCOUNT);
    for (const method of methods)
      this.salesByMethod.set(method, (this.salesByMethod.get(method) ?? 0) + 1);
    this.discounts += Number(sale.discount);
    this.subtotal += Number(sale.subtotal);
    for (const line of sale.lines) {
      if (line.quantity <= 0) continue;
      const kept = (line.quantity - line.returned) / line.quantity;
      if (kept <= 0) continue;
      // The line's own discount only: its share of the bill discount is not part of its price.
      const ownDiscount = round(Number(line.discount) - Number(line.billShare));
      const net = round(line.quantity * Number(line.unitPrice) - ownDiscount);
      const category = line.categoryName || "Other";
      this.spendByCategory.set(category, (this.spendByCategory.get(category) ?? 0) + net * kept);
      const name =
        line.variantName === line.productName
          ? line.productName
          : `${line.productName} - ${line.variantName}`;
      this.unitsByItem.set(name, (this.unitsByItem.get(name) ?? 0) + line.quantity - line.returned);
    }
  }

  result(): CustomerSalesInsightsDto {
    const newestFirst = <T extends { at: string }>(list: T[]) =>
      [...list].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    const totalSpend = [...this.spendByCategory.values()].reduce((sum, value) => sum + value, 0);
    return {
      count: this.sales,
      lastPurchaseAt: this.lastPurchaseAt,
      credit: newestFirst(this.credit),
      owed: newestFirst(this.owed),
      preferences: {
        categories: [...this.spendByCategory.entries()]
          .map(([name, spend]) => ({
            name,
            spend: round(spend),
            share: totalSpend > 0 ? Math.round((spend / totalSpend) * 100) : 0,
          }))
          .sort((a, b) => b.spend - a.spend),
        items: [...this.unitsByItem.entries()]
          .map(([name, units]) => ({ name, units }))
          .sort((a, b) => b.units - a.units)
          .slice(0, 3),
        methods: [...this.salesByMethod.entries()]
          .map(([code, count]) => ({
            code,
            count,
            share: Math.round((count / this.sales) * 100),
          }))
          .sort((a, b) => b.count - a.count),
        discountPercent:
          this.subtotal > 0 ? Math.round((this.discounts / this.subtotal) * 1000) / 10 : 0,
      },
    };
  }
}
