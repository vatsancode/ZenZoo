import { apiFetch } from "./apiFetch";
import { redirectToSignInIfUnauthorized } from "./auth";
import { ensureStoreId } from "./storeContext";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** The server's GstReportDto (server/api/src/capabilities/reads/getGstReport.ts). Money in rupee strings. */
export interface GstReport {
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
  bills: {
    day: string;
    kind: "sale" | "return";
    number: string | null;
    saleNumber: string | null;
    customer: string;
    taxable: string;
    cgst: string;
    sgst: string;
    total: string;
  }[];
  tillSales: string;
}

/** One month (YYYY-MM) of the current store's GST. */
export async function getGstReport(month: string): Promise<GstReport> {
  const storeId = await ensureStoreId();
  const query = new URLSearchParams({
    storeId,
    month,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  const response = await apiFetch(`${API_URL}/gst-report?${query}`, { credentials: "include" });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    let message = "Couldn't load the GST report.";
    try {
      message = ((await response.json()) as { error?: string }).error ?? message;
    } catch {
      // keep the plain message
    }
    throw new Error(message);
  }
  return (await response.json()) as GstReport;
}

const cell = (value: string | number) => {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The whole report as CSV (opens in Excel and Google Sheets): one section after another. */
export function gstReportCsv(report: GstReport): string {
  const rows: (string | number)[][] = [
    ["GST report", report.month],
    ["GSTIN", report.gstin ?? ""],
    ["Business name", report.businessName ?? ""],
    [],
    ["Taxable value", "CGST", "SGST", "Total GST"],
    [report.taxable, report.cgst, report.sgst, report.tax],
    [],
    ["By rate"],
    ["Rate %", "Sold (taxable)", "Returned (taxable)", "Net taxable", "CGST", "SGST", "GST"],
    ...report.rates.map((r) => [
      r.rate,
      r.soldTaxable,
      r.returnedTaxable,
      r.taxable,
      r.cgst,
      r.sgst,
      r.tax,
    ]),
    [],
    ["By HSN"],
    ["HSN", "Quantity", "Taxable", "GST"],
    ...report.hsn.map((r) => [r.hsn ?? "No HSN", r.quantity, r.taxable, r.tax]),
    [],
    ["Bills and returns"],
    ["Date", "Number", "Against sale", "Customer", "Taxable", "CGST", "SGST", "Total"],
    ...report.bills.map((b) => [
      b.day,
      b.number ?? "",
      b.saleNumber ?? "",
      b.customer,
      b.taxable,
      b.cgst,
      b.sgst,
      b.total,
    ]),
    [],
    ["Till sales (no GST recorded)", report.tillSales],
  ];
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
