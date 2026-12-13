import { buildBill, toPaise, type Bill } from "@zenzoo/pricing";
import type { Sale } from "../sales";

/** The printed bill for a saved sale. The figures are worked out in @zenzoo/pricing. */
export function billOfSale(sale: Sale): Bill {
  return buildBill({
    number: sale.number,
    soldAt: sale.soldAt ?? `${sale.date}T00:00:00`,
    storeName: sale.storeName ?? "",
    gstin: sale.gstin,
    gstBusinessName: sale.gstBusinessName,
    address: sale.address,
    phone: sale.phone,
    email: sale.email,
    customerName: sale.customerName,
    voided: Boolean(sale.voided),
    lines: sale.lines.map((line) => ({
      name: line.name,
      quantity: line.quantity,
      unit: line.unit,
      unitPrice: toPaise(line.unitPrice),
      lineDiscount: toPaise(line.discount),
      lineTotal: toPaise(line.lineTotal ?? 0),
      tax: toPaise(line.tax ?? 0),
      gstRate: line.gstRate ?? 0,
      gstIncluded: line.gstIncluded ?? false,
      hsnCode: line.hsnCode,
    })),
    subtotal: toPaise(sale.subtotal),
    lineDiscounts: toPaise(sale.lineDiscounts),
    billDiscount: toPaise(sale.billDiscount),
    total: toPaise(sale.total),
    payments: sale.payments.map((payment) => ({
      name: payment.methodName ?? payment.method,
      amount: toPaise(payment.amount),
    })),
    creditUsed: toPaise(sale.creditUsed ?? 0),
    due: toPaise(sale.dueAmount ?? 0),
  });
}
