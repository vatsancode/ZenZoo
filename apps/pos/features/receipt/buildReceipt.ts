import type { Bill } from "../billing/usePosBills";
import { lineNet, methodLabel, saleDiscountTotal, type Sale } from "../sales/salesData";
import { formatWhen, nextReceiptNumber, type ReceiptData } from "./receipt";

/** The receipt for a sale that has just been completed at the till. */
export function receiptFromBill(
  bill: Bill,
  customerName: string,
  payments: { label: string; amount: number }[],
  changeGiven: number,
): ReceiptData {
  return {
    number: nextReceiptNumber(),
    when: formatWhen(new Date()),
    customerName,
    lines: bill.lines.map((line) => ({
      name: line.name,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      total: Math.round(line.quantity * line.unitPrice),
    })),
    subtotal: bill.priced.subtotal,
    discount: bill.priced.lineDiscounts + bill.priced.billDiscount,
    total: bill.priced.total,
    payments,
    changeGiven,
  };
}

/** A copy of the receipt for a sale already made, for the Reprint button. */
export function receiptFromSale(sale: Sale): ReceiptData {
  const [year, month, day] = sale.date.split("-").map(Number);
  const payments = [
    ...sale.payments.map((payment) => ({
      label: methodLabel(payment.method),
      amount: payment.amount,
    })),
    ...(sale.creditUsed ? [{ label: "Store credit", amount: sale.creditUsed }] : []),
    ...(sale.dueAmount ? [{ label: "On account", amount: sale.dueAmount }] : []),
  ];
  const change = sale.payments.reduce(
    (sum, payment) =>
      payment.tendered && payment.tendered > payment.amount
        ? sum + (payment.tendered - payment.amount)
        : sum,
    0,
  );
  return {
    number: sale.number,
    // Only the day is kept on a sale, so a copy shows the day without a time.
    when: formatWhen(new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1)).replace(/ \d+:\d+ [AP]M$/, ""),
    customerName: sale.customerName,
    lines: sale.lines.map((line) => ({
      name: line.name,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      total: lineNet(line),
    })),
    subtotal: sale.subtotal,
    discount: saleDiscountTotal(sale),
    total: sale.total,
    payments,
    changeGiven: change,
    duplicate: true,
  };
}
