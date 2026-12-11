import { toPaise } from "@zenzoo/pricing";
import { z } from "zod";
import { UserFacingError } from "../../shared/errors";
import { toQuantity } from "../../shared/quantity";
import { assertStoreAccess } from "../../shared/storeAccess";
import { runInTenantContext } from "../../shared/tenantContext";
import { defineCapability } from "../capability";
import { buildGstReport, type BillRow, type ReportSale } from "../gst/report";

export interface GetGstReportInput {
  storeId: string;
  /** YYYY-MM. */
  month: string;
  /** The shop's time zone, so a sale lands on the day the shop saw it. Defaults to UTC. */
  timeZone?: string;
}

/** Money as rupee strings with two decimals. CGST and SGST are half of tax each. */
export interface GstReportDto {
  month: string;
  gstin: string | null;
  businessName: string | null;
  taxable: string;
  cgst: string;
  sgst: string;
  tax: string;
  rates: {
    rate: number;
    soldTaxable: string;
    returnedTaxable: string;
    taxable: string;
    cgst: string;
    sgst: string;
    tax: string;
  }[];
  hsn: { hsn: string | null; quantity: number; taxable: string; tax: string }[];
  bills: (Omit<BillRow, "taxable" | "tax" | "total"> & {
    taxable: string;
    cgst: string;
    sgst: string;
    total: string;
  })[];
  /** What the store's tills sold in the month: they record no GST, so it is not in the report. */
  tillSales: string;
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const rupees = (paise: number) => (paise / 100).toFixed(2);
const paise = (value: { toFixed(places: number): string }) => toPaise(value.toFixed(2));

function dayFormatter(timeZone: string): (at: Date) => string {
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

export const getGstReport = defineCapability<GetGstReportInput, GstReportDto>({
  name: "getGstReport",
  kind: "read",
  description:
    "One store's GST for one month, for its GST return: taxable value and GST (CGST and SGST are half each) by rate and by HSN code, and every bill and return with its tax. Only sales made with the store's GST on count. A return counts in the month it was made, with GST given back in the same share as the money refunded. Till sales record no GST; their total is given as tillSales. Get storeId from listStores; month is YYYY-MM; pass timeZone as the shop's time zone, such as Asia/Kolkata. Money is in rupees.",
  input: z.object({
    storeId: z.string().describe("The store's id, from listStores."),
    month: z.string().describe("The month, YYYY-MM."),
    timeZone: z.string().optional().describe("The shop's time zone, such as Asia/Kolkata."),
  }),
  requiredPermission: "sales:view",
  async handler(actor, input) {
    if (!MONTH.test(input.month)) throw new UserFacingError("Choose a month, like 2026-12.");
    const dayOf = dayFormatter(input.timeZone ?? "UTC");
    const inMonth = (at: Date) => dayOf(at).slice(0, 7) === input.month;
    await assertStoreAccess(actor, input.storeId);
    const [year, month] = input.month.split("-").map(Number) as [number, number];
    // Padded by a day each side, then cut to the month by the shop's own calendar.
    const window = {
      gte: new Date(Date.UTC(year, month - 1, 0)),
      lt: new Date(Date.UTC(year, month, 2)),
    };

    return runInTenantContext(actor, async (tx) => {
      const tenant_id = actor.tenantId;
      const store_id = input.storeId;
      const store = await tx.stores.findFirst({
        where: { id: store_id, tenant_id },
        select: { gstin: true, gst_business_name: true },
      });

      // Sales made with GST on in the month, and sales from any month with a return in this one.
      const [madeIds, returnedIds, tillRows] = await Promise.all([
        tx.sales.findMany({
          where: {
            tenant_id,
            store_id,
            status: "completed",
            gstin: { not: null },
            sold_at: window,
          },
          select: { id: true },
        }),
        tx.sale_returns.findMany({
          where: {
            tenant_id,
            store_id,
            status: "completed",
            created_at: window,
            sales: { gstin: { not: null } },
          },
          select: { sale_id: true },
        }),
        tx.sales.findMany({
          where: { tenant_id, store_id, status: "completed", source: "pos", sold_at: window },
          select: { sold_at: true, total_amount: true },
        }),
      ]);
      const ids = [...new Set([...madeIds.map((s) => s.id), ...returnedIds.map((r) => r.sale_id)])];

      const rows = await tx.sales.findMany({
        where: { id: { in: ids }, tenant_id },
        select: {
          sale_number: true,
          sold_at: true,
          customers: { select: { name: true } },
          sale_items: {
            orderBy: { id: "asc" },
            select: {
              id: true,
              quantity: true,
              line_total: true,
              tax_amount: true,
              gst_rate: true,
              hsn_code: true,
            },
          },
          sale_returns: {
            where: { status: "completed" },
            orderBy: [{ created_at: "asc" }, { return_number: "asc" }],
            select: {
              return_number: true,
              created_at: true,
              value_amount: true,
              refund_amount: true,
              sale_return_items: { select: { sale_item_id: true, quantity: true } },
            },
          },
        },
      });

      const sales: ReportSale[] = rows.map((row) => ({
        number: row.sale_number,
        day: dayOf(row.sold_at),
        customer: row.customers?.name ?? "Walk-in customer",
        inMonth: inMonth(row.sold_at),
        lines: row.sale_items.map((item) => ({
          id: item.id,
          quantity: toQuantity(item.quantity),
          total: paise(item.line_total),
          tax: paise(item.tax_amount),
          rate: item.gst_rate.toNumber(),
          hsn: item.hsn_code,
        })),
        returns: row.sale_returns.map((ret) => ({
          number: ret.return_number,
          day: dayOf(ret.created_at),
          inMonth: inMonth(ret.created_at),
          value: paise(ret.value_amount),
          refund: paise(ret.refund_amount),
          items: ret.sale_return_items.map((item) => ({
            saleItemId: item.sale_item_id,
            quantity: toQuantity(item.quantity),
          })),
        })),
      }));

      const report = buildGstReport(sales);
      const tillSales = tillRows
        .filter((row) => inMonth(row.sold_at))
        .reduce((sum, row) => sum + paise(row.total_amount), 0);
      return {
        month: input.month,
        gstin: store?.gstin ?? null,
        businessName: store?.gst_business_name ?? null,
        taxable: rupees(report.taxable),
        cgst: rupees(report.tax / 2),
        sgst: rupees(report.tax / 2),
        tax: rupees(report.tax),
        rates: report.rates.map((row) => ({
          rate: row.rate,
          soldTaxable: rupees(row.soldTaxable),
          returnedTaxable: rupees(row.returnedTaxable),
          taxable: rupees(row.taxable),
          cgst: rupees(row.tax / 2),
          sgst: rupees(row.tax / 2),
          tax: rupees(row.tax),
        })),
        hsn: report.hsn.map((row) => ({
          hsn: row.hsn,
          quantity: row.quantity,
          taxable: rupees(row.taxable),
          tax: rupees(row.tax),
        })),
        bills: report.bills.map((bill) => ({
          ...bill,
          taxable: rupees(bill.taxable),
          cgst: rupees(bill.tax / 2),
          sgst: rupees(bill.tax / 2),
          total: rupees(bill.total),
        })),
        tillSales: rupees(tillSales),
      };
    });
  },
});
