import type { Paise } from "@zenzoo/pricing";
import { toPrintable, type PrintLine } from "../../services/printer/escpos";
import type { ReceiptData, ReceiptTemplate } from "./receipt";

/** 123456 paise -> "1,234.56". Indian digit grouping, always two decimals, no currency sign. */
export function receiptMoney(paise: Paise): string {
  const negative = paise < 0;
  const abs = Math.abs(paise);
  const rupees = String(Math.floor(abs / 100));
  const grouped =
    rupees.length > 3
      ? `${rupees.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${rupees.slice(-3)}`
      : rupees;
  return `${negative ? "-" : ""}${grouped}.${String(abs % 100).padStart(2, "0")}`;
}

const center = (text: string, columns: number) =>
  text.length >= columns ? text.slice(0, columns) : " ".repeat(Math.floor((columns - text.length) / 2)) + text;

/**
 * Left text and right text on one line, the right one against the edge. When both can't fit (large
 * text on narrow paper), the left goes on its own line and the right goes under it, so nothing
 * runs past the edge of the paper.
 */
function row(left: string, right: string, columns: number): string[] {
  if (left.length + 1 + right.length <= columns) {
    return [left + " ".repeat(columns - left.length - right.length) + right];
  }
  const clippedRight = right.slice(0, columns);
  return [left.slice(0, columns), " ".repeat(columns - clippedRight.length) + clippedRight];
}

/** Breaks a long name onto more lines at spaces, so nothing is cut off. */
function wrap(text: string, columns: number): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/)) {
    if (current !== "" && current.length + 1 + word.length > columns) {
      lines.push(current);
      current = word;
    } else {
      current = current === "" ? word : `${current} ${word}`;
    }
  }
  if (current !== "") lines.push(current);
  return lines.map((line) => line.slice(0, columns));
}

/**
 * The receipt as plain lines, `columns` characters wide (32 for 58mm paper, 48 for 80mm). The
 * preview on screen shows exactly these lines and the printer prints exactly these lines, so what
 * the cashier sees is what the customer gets.
 */
export function renderReceiptText(
  data: ReceiptData,
  template: ReceiptTemplate,
  columns: number,
): string[] {
  return renderReceiptLines(data, template, columns).map((line) => (typeof line === "string" ? line : line.text));
}

/** The same lines for the printer, with the store name, DUPLICATE and TOTAL in bold. */
export function renderReceiptLines(
  data: ReceiptData,
  template: ReceiptTemplate,
  columns: number,
): PrintLine[] {
  // Text the printer can't show ("₹", other scripts) is replaced BEFORE laying out, so "Rs" is
  // counted in the width and the preview shows exactly what prints.
  data = {
    ...data,
    number: toPrintable(data.number),
    when: toPrintable(data.when),
    customerName: toPrintable(data.customerName),
    lines: data.lines.map((line) => ({ ...line, name: toPrintable(line.name) })),
    payments: data.payments.map((payment) => ({ ...payment, label: toPrintable(payment.label) })),
  };
  template = {
    ...template,
    storeName: toPrintable(template.storeName),
    addressLines: template.addressLines.map(toPrintable),
    phone: toPrintable(template.phone),
    footerLines: template.footerLines.map(toPrintable),
  };
  const rule = "-".repeat(columns);
  const out: PrintLine[] = [];
  const bold = (text: string): PrintLine => ({ text, bold: true });

  if (data.duplicate) out.push(bold(center("*** DUPLICATE ***", columns)), "");
  // Header and footer lines wrap at spaces and stay centred, so a long store name isn't cut off.
  const centred = (text: string) => wrap(text, columns).map((part) => center(part, columns));
  out.push(...centred(template.storeName.toUpperCase()).map(bold));
  for (const line of template.addressLines) out.push(...centred(line));
  if (template.phone) out.push(...centred(template.phone));
  out.push(rule);

  out.push(...row("Bill", data.number, columns));
  out.push(...row("Date", data.when, columns));
  if (template.showCustomer && data.customerName) out.push(...row("Customer", data.customerName, columns));
  out.push(rule);

  for (const line of data.lines) {
    if (template.showItemRate) {
      out.push(...wrap(line.name, columns));
      out.push(...row(`  ${line.quantity} x ${receiptMoney(line.unitPrice)}`, receiptMoney(line.total), columns));
    } else {
      out.push(...row(`${line.quantity} x ${line.name}`, receiptMoney(line.total), columns));
    }
  }
  out.push(rule);

  out.push(...row("Subtotal", receiptMoney(data.subtotal), columns));
  if (data.discount > 0) out.push(...row("Discount", `-${receiptMoney(data.discount)}`, columns));
  out.push(...row("TOTAL", `Rs ${receiptMoney(data.total)}`, columns).map(bold));
  out.push(rule);

  for (const payment of data.payments) out.push(...row(payment.label, receiptMoney(payment.amount), columns));
  if (data.changeGiven > 0) out.push(...row("Change", receiptMoney(data.changeGiven), columns));

  if (template.footerLines.length > 0) {
    out.push(rule);
    for (const line of template.footerLines) out.push(...centred(line));
  }
  return out;
}
