// The payment lines as the cashier fills them in, and the arithmetic between them. No screen code
// here, so the rules can be tested on their own.

import { toPaise, type Paise } from "@zenzoo/pricing";

/** One way the customer is paying, as the cashier is filling it in. */
export interface PayLine {
  /** The chosen method's id, or blank while nothing is chosen. */
  method: string;
  /** Rupees as typed: how much of the bill this method pays. Blank on the last line = the rest. */
  amount: string;
  /** For cash: rupees the customer handed over. Blank means the exact amount. */
  tendered: string;
}

export const blankLine = (): PayLine => ({ method: "", amount: "", tendered: "" });

/** What a money box accepts: digits with at most 2 decimals. */
export const MONEY_TEXT = /^\d{0,9}(\.\d{0,2})?$/;

/** Rupees as typed -> paise; null when nothing was typed. */
export function typedPaise(value: string): Paise | null {
  if (value.trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? toPaise(number) : 0;
}

/** What each line pays towards the bill. A blank last line takes whatever is left. */
export function lineAmounts(lines: PayLine[], payNow: Paise): Paise[] {
  return lines.map((line, index) => {
    const own = typedPaise(line.amount);
    if (own !== null) return own;
    if (index !== lines.length - 1) return 0;
    const others = lines.reduce(
      (sum, other, i) => (i === index ? sum : sum + (typedPaise(other.amount) ?? 0)),
      0,
    );
    return Math.max(payNow - others, 0);
  });
}

/**
 * Cash received was typed against a particular amount: where a change to the lines moves that
 * amount, it is cleared so the cashier enters it again.
 */
export function clearStaleCash(before: PayLine[], after: PayLine[], payNow: Paise): PayLine[] {
  const was = lineAmounts(before, payNow);
  const now = lineAmounts(after, payNow);
  return after.map((line, index) =>
    line.tendered !== "" && was[index] !== now[index] ? { ...line, tendered: "" } : line,
  );
}

/**
 * Sets one line's amount. With two payments the other one takes the rest, so typing 100 on one
 * leaves 130 on the other without touching it; with more, the blank last one balances.
 */
export function withAmount(
  lines: PayLine[],
  index: number,
  text: string,
  payNow: Paise,
): PayLine[] {
  let next = lines.map((line, i) => (i === index ? { ...line, amount: text } : line));
  if (lines.length === 2) {
    const other = index === 0 ? 1 : 0;
    const typed = typedPaise(text);
    const rest = typed === null ? "" : String(Math.max(payNow - typed, 0) / 100);
    next = next.map((line, i) => (i === other ? { ...line, amount: rest } : line));
  }
  return clearStaleCash(lines, next, payNow);
}

/** Change to give back across the cash lines. */
export function changeDue(
  lines: PayLine[],
  payNow: Paise,
  isCash: (method: string) => boolean,
): Paise {
  const amounts = lineAmounts(lines, payNow);
  return lines.reduce((sum, line, index) => {
    const given = typedPaise(line.tendered);
    const amount = amounts[index] ?? 0;
    return isCash(line.method) && given !== null && given > amount ? sum + (given - amount) : sum;
  }, 0);
}
