import { toPaise, type Paise } from "@zenzoo/pricing";
import { useState } from "react";
import { formatRupees } from "../billing/money";
import { MOCK_CUSTOMERS, WALK_IN_ID, type PosCustomer } from "./customers";
import { CASH, MOCK_PAYMENT_OPTIONS, ON_ACCOUNT } from "./paymentOptions";

/** One way the customer is paying, as the cashier is filling it in. */
export interface PayLine {
  method: string;
  /** Rupees as typed. Blank on the last line means "whatever is left". */
  amount: string;
  /** For cash: rupees the customer handed over. Blank means the exact amount. */
  tendered: string;
}

const blankLine = (): PayLine => ({ method: "", amount: "", tendered: "" });

/** Rupees as typed -> paise; null when nothing was typed. */
export function typedPaise(value: string): Paise | null {
  if (value.trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? toPaise(number) : 0;
}

/**
 * Who is paying and how, for one bill: the customer (walk-in by default), one or more payment
 * lines, and what is still to pay. `payNow` is what the bill needs after anything already held.
 */
export function usePayment(payNow: Paise) {
  const options = MOCK_PAYMENT_OPTIONS;
  const [customerId, setCustomerId] = useState(WALK_IN_ID);
  const [pay, setPay] = useState<PayLine[]>([blankLine()]);

  const customer: PosCustomer | undefined = MOCK_CUSTOMERS.find((c) => c.id === customerId);

  const typedOthers = (index: number) =>
    pay.reduce((sum, line, i) => (i === index ? sum : sum + (typedPaise(line.amount) ?? 0)), 0);

  const amounts: Paise[] = pay.map((line, index) => {
    const own = typedPaise(line.amount);
    if (own !== null) return own;
    return index === pay.length - 1 ? Math.max(payNow - typedOthers(index), 0) : 0;
  });

  const covered = amounts.reduce((sum, value) => sum + value, 0);
  const remaining = payNow - covered;

  const onAccount = pay.reduce(
    (sum, line, index) => (line.method === ON_ACCOUNT ? sum + (amounts[index] ?? 0) : sum),
    0,
  );

  const changeGiven = pay.reduce((sum, line, index) => {
    const given = typedPaise(line.tendered);
    const amount = amounts[index] ?? 0;
    return line.method === CASH && given !== null && given > amount ? sum + (given - amount) : sum;
  }, 0);

  const methodChips = [
    ...options.methods.map((method) => ({ code: method.code, name: method.name })),
    ...(customer ? [{ code: ON_ACCOUNT, name: "Pay later" }] : []),
  ];

  /** The first thing still wrong with the payment, or null when it can be completed. */
  function problem(): string | null {
    if (payNow === 0) return null;
    for (let index = 0; index < pay.length; index += 1) {
      const line = pay[index]!;
      const amount = amounts[index] ?? 0;
      const which = pay.length > 1 ? ` for payment ${index + 1}` : "";
      if (line.method === "") return `Choose how the customer is paying${which}.`;
      if (amount <= 0) return `Enter the amount${which}.`;
      const given = typedPaise(line.tendered);
      if (line.method === CASH && given !== null && given < amount) {
        return `Balance to be paid ${formatRupees(amount - given)}.`;
      }
    }
    if (remaining > 0) return `${formatRupees(remaining)} is still to be paid.`;
    if (remaining < 0) return `The payments are ${formatRupees(-remaining)} more than the bill.`;
    return null;
  }

  function pickCustomer(id: string) {
    setCustomerId(id);
    // "Pay later" only makes sense for a known customer, so a change of customer starts over.
    setPay([blankLine()]);
  }

  function updateLine(index: number, patch: Partial<PayLine>) {
    setPay((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  /**
   * The amount typed on one payment. With two payments the other one takes whatever is left, so
   * typing 100 on Cash leaves 130 on UPI without touching it; with more, the last one balances.
   */
  function setLineAmount(index: number, text: string) {
    setPay((current) => {
      const next = current.map((line, i) => (i === index ? { ...line, amount: text } : line));
      if (current.length !== 2) return next;
      const other = index === 0 ? 1 : 0;
      const typed = typedPaise(text);
      const rest = typed === null ? "" : String(Math.max(payNow - typed, 0) / 100);
      return next.map((line, i) => (i === other ? { ...line, amount: rest, tendered: "" } : line));
    });
  }

  function chooseMethod(index: number, method: string) {
    // Which account the money lands in is mapped to the method in Settings, not chosen here.
    updateLine(index, { method, tendered: "" });
  }

  function addLine() {
    // Fix the last line at what it covers now, so the new one picks up whatever is left.
    setPay((current) => [
      ...current.map((line, index) =>
        index === current.length - 1
          ? { ...line, amount: String((amounts[index] ?? 0) / 100) }
          : line,
      ),
      blankLine(),
    ]);
  }

  function removeLine(index: number) {
    setPay((current) => {
      const left = current.filter((_, i) => i !== index);
      // Back to one payment: it covers the whole bill again, so drop any amount typed for the split.
      return left.length === 1 ? [{ ...left[0]!, amount: "" }] : left;
    });
  }

  /**
   * Split the bill across more than one payment. The first keeps its method but its amount is
   * cleared for the cashier to type; the second picks up whatever is left.
   */
  function startSplit() {
    setPay((current) => [{ ...current[0]!, amount: "", tendered: "" }, blankLine()]);
  }

  /** Back to a single payment for the whole bill, keeping the first payment's method. */
  function endSplit() {
    setPay((current) => [{ ...current[0]!, amount: "", tendered: "" }]);
  }

  return {
    options,
    customer,
    pay,
    amounts,
    remaining,
    onAccount,
    changeGiven,
    methodChips,
    missing: problem(),
    pickCustomer,
    updateLine,
    chooseMethod,
    addLine,
    removeLine,
    startSplit,
    endSplit,
    setLineAmount,
  };
}

export type Payment = ReturnType<typeof usePayment>;
