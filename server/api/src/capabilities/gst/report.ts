import { returnTaxes, type Paise } from "@zenzoo/pricing";

/**
 * The monthly GST report, worked out from plain facts about sales and returns (no database), so
 * its sums can be checked without one. Money is in paise. A sale counts in the month it was
 * made; a return counts in the month it was made, whatever month its sale was in.
 */

export interface ReportLine {
  id: string;
  quantity: number;
  /** What the customer paid for the line, GST included. */
  total: Paise;
  tax: Paise;
  /** The rate as a number, e.g. 5 or 12.5. */
  rate: number;
  hsn: string | null;
}

export interface ReportReturn {
  number: string | null;
  day: string;
  inMonth: boolean;
  value: Paise;
  refund: Paise;
  items: { saleItemId: string; quantity: number }[];
}

export interface ReportSale {
  number: string | null;
  day: string;
  customer: string;
  /** Made in the month (else it is here only for a return made in the month). */
  inMonth: boolean;
  lines: ReportLine[];
  /** Every completed return of the sale, oldest first: earlier ones decide how later ones round. */
  returns: ReportReturn[];
}

export interface RateRow {
  rate: number;
  soldTaxable: Paise;
  soldTax: Paise;
  returnedTaxable: Paise;
  returnedTax: Paise;
  /** Sold less returned. CGST and SGST are half of `tax` each. */
  taxable: Paise;
  tax: Paise;
}

export interface HsnRow {
  /** null for items with no HSN code. */
  hsn: string | null;
  quantity: number;
  taxable: Paise;
  tax: Paise;
}

export interface BillRow {
  day: string;
  kind: "sale" | "return";
  number: string | null;
  /** The sale a return was made against. */
  saleNumber: string | null;
  customer: string;
  /** Negative for a return. */
  taxable: Paise;
  tax: Paise;
  total: Paise;
}

export interface GstReport {
  taxable: Paise;
  tax: Paise;
  rates: RateRow[];
  hsn: HsnRow[];
  bills: BillRow[];
}

const exact = (value: number) => Math.round(value * 1000) / 1000;

export function buildGstReport(sales: ReportSale[]): GstReport {
  const rates = new Map<number, RateRow>();
  const hsn = new Map<string, HsnRow>();
  const bills: BillRow[] = [];

  const rateRow = (rate: number) => {
    let row = rates.get(rate);
    if (!row) {
      row = {
        rate,
        soldTaxable: 0,
        soldTax: 0,
        returnedTaxable: 0,
        returnedTax: 0,
        taxable: 0,
        tax: 0,
      };
      rates.set(rate, row);
    }
    return row;
  };
  const hsnRow = (code: string | null) => {
    const key = code ?? "";
    let row = hsn.get(key);
    if (!row) {
      row = { hsn: code, quantity: 0, taxable: 0, tax: 0 };
      hsn.set(key, row);
    }
    return row;
  };

  for (const sale of sales) {
    if (sale.inMonth) {
      let taxable = 0;
      let tax = 0;
      let total = 0;
      for (const line of sale.lines) {
        const lineTaxable = line.total - line.tax;
        const rate = rateRow(line.rate);
        rate.soldTaxable += lineTaxable;
        rate.soldTax += line.tax;
        const code = hsnRow(line.hsn);
        code.quantity = exact(code.quantity + line.quantity);
        code.taxable += lineTaxable;
        code.tax += line.tax;
        taxable += lineTaxable;
        tax += line.tax;
        total += line.total;
      }
      bills.push({
        day: sale.day,
        kind: "sale",
        number: sale.number,
        saleNumber: null,
        customer: sale.customer,
        taxable,
        tax,
        total,
      });
    }

    if (sale.returns.length === 0) continue;
    const worked = returnTaxes(
      sale.lines.map((line) => ({
        id: line.id,
        quantity: line.quantity,
        total: line.total,
        tax: line.tax,
      })),
      sale.returns,
    );
    const lineById = new Map(sale.lines.map((line) => [line.id, line]));
    sale.returns.forEach((ret, index) => {
      if (!ret.inMonth) return;
      let taxable = 0;
      let tax = 0;
      for (const part of worked[index]!.lines) {
        const line = lineById.get(part.saleItemId);
        if (!line) continue;
        const partTaxable = part.refund - part.refundTax;
        const rate = rateRow(line.rate);
        rate.returnedTaxable += partTaxable;
        rate.returnedTax += part.refundTax;
        const code = hsnRow(line.hsn);
        code.quantity = exact(code.quantity - part.quantity);
        code.taxable -= partTaxable;
        code.tax -= part.refundTax;
        taxable += partTaxable;
        tax += part.refundTax;
      }
      bills.push({
        day: ret.day,
        kind: "return",
        number: ret.number,
        saleNumber: sale.number,
        customer: sale.customer,
        taxable: -taxable,
        tax: -tax,
        total: -Math.min(ret.refund, ret.value),
      });
    });
  }

  const rateRows = [...rates.values()]
    .map((row) => ({
      ...row,
      taxable: row.soldTaxable - row.returnedTaxable,
      tax: row.soldTax - row.returnedTax,
    }))
    .sort((a, b) => a.rate - b.rate);
  return {
    taxable: rateRows.reduce((sum, row) => sum + row.taxable, 0),
    tax: rateRows.reduce((sum, row) => sum + row.tax, 0),
    rates: rateRows,
    hsn: [...hsn.values()].sort((a, b) =>
      a.hsn === null ? 1 : b.hsn === null ? -1 : a.hsn.localeCompare(b.hsn),
    ),
    bills: bills.sort(
      (a, b) => a.day.localeCompare(b.day) || (a.number ?? "").localeCompare(b.number ?? ""),
    ),
  };
}
