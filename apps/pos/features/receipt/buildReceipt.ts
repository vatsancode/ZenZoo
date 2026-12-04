import { CASH } from "../payment/paymentOptions";
import { WALK_IN_NAME } from "../payment/customers";
import type { SaleRecord } from "../sales/saleRecord";
import { formatWhen, type ReceiptData } from "./receipt";

/**
 * The receipt for a sale saved on this till, built only from what was saved - so a reprint carries
 * the same number, time, prices and change as the original. `duplicate` marks a reprint.
 */
export function receiptFromRecord(
  sale: SaleRecord,
  options?: { duplicate?: boolean },
): ReceiptData {
  return {
    number: sale.receiptNumber,
    when: formatWhen(new Date(sale.soldAt)),
    customerName: sale.customer?.name ?? WALK_IN_NAME,
    lines: sale.lines.map((line) => ({
      name: line.name,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      total: line.gross,
    })),
    subtotal: sale.subtotal,
    discount: sale.subtotal - sale.total,
    total: sale.total,
    payments: sale.payments.map((payment) => ({ label: payment.name, amount: payment.amount })),
    changeGiven: sale.change,
    paidInCash: sale.payments.some((payment) => payment.code === CASH),
    ...(options?.duplicate ? { duplicate: true } : {}),
  };
}
