import type { Paise } from "@zenzoo/pricing";
import { useEffect, useRef, useState } from "react";
import { formatRupees } from "../billing/money";
import type { PosCustomer } from "./customers";
import {
  blankLine,
  changeDue,
  lineAmounts,
  typedPaise,
  withAmount,
  type PayLine,
} from "./payLines";
import { CASH } from "./paymentOptions";
import { useChosenCustomer } from "./useCustomers";
import { usePaymentMethods } from "./usePaymentMethods";

/**
 * Who is paying and how, for one bill: the customer (walk-in by default), one or more payment
 * lines, and what is still to pay. `payNow` is what the bill needs.
 */
export function usePayment(payNow: Paise) {
  const { methods, loading: methodsLoading } = usePaymentMethods();
  const [pay, setPay] = useState<PayLine[]>([blankLine()]);
  const [removedName, setRemovedName] = useState<string | null>(null);

  // A customer archived while chosen: back to walk-in.
  const [customer, setCustomer] = useChosenCustomer((removed) => setRemovedName(removed.name));

  // A method switched off while chosen: that payment goes back to having no method.
  const [removedMethod, setRemovedMethod] = useState<string | null>(null);
  const knownNames = useRef(new Map<string, string>());
  useEffect(() => {
    if (methodsLoading) return;
    const offered = (id: string) => methods.some((method) => method.id === id);
    const gone = pay.find(
      (line) => line.method !== "" && !offered(line.method),
    );
    if (gone) {
      setRemovedMethod(knownNames.current.get(gone.method) ?? "That payment method");
      setPay((current) =>
        current.map((line) =>
          line.method === "" || offered(line.method)
            ? line
            : { ...line, method: "", tendered: "" },
        ),
      );
    }
    for (const method of methods) knownNames.current.set(method.id, method.name);
    // Only a change in what is offered can take a choice away.
  }, [methods, methodsLoading]);

  /** Cash is the one method with money handed over and change given back. */
  const isCash = (id: string) => methods.some((m) => m.id === id && m.code === CASH);

  const amounts = lineAmounts(pay, payNow);
  const covered = amounts.reduce((sum, value) => sum + value, 0);
  const remaining = payNow - covered;
  const changeGiven = changeDue(pay, payNow, isCash);

  // Pay later is not offered until the till can check the customer's balance with the server.
  const methodChips = methods.map((method) => ({ id: method.id, name: method.name }));

  /** Why there is nothing, or not yet everything, to choose from. */
  const methodsNote = methodsLoading
    ? "Loading payment methods. They need the internet the first time."
    : methods.length === 0
      ? "No payment methods. Add one in admin Settings."
      : null;

  /** The first thing still wrong with the payment, or null when it can be completed. */
  function problem(): string | null {
    if (payNow === 0) return null;
    if (methodsLoading) return "Loading payment methods.";
    for (let index = 0; index < pay.length; index += 1) {
      const line = pay[index]!;
      const amount = amounts[index] ?? 0;
      const which = pay.length > 1 ? ` for payment ${index + 1}` : "";
      if (!methodChips.some((chip) => chip.id === line.method)) {
        return `Choose how the customer is paying${which}.`;
      }
      if (amount <= 0) return `Enter the amount${which}.`;
      const given = typedPaise(line.tendered);
      if (isCash(line.method) && given !== null && given < amount) {
        return `Balance to be paid ${formatRupees(amount - given)}.`;
      }
    }
    if (remaining > 0) return `${formatRupees(remaining)} is still to be paid.`;
    if (remaining < 0) return `The payments are ${formatRupees(-remaining)} more than the bill.`;
    return null;
  }

  /** Pass nothing for a walk-in customer. */
  function pickCustomer(picked?: PosCustomer) {
    setCustomer(picked);
    setRemovedName(null);
  }

  function updateLine(index: number, patch: Partial<PayLine>) {
    setPay((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  function setLineAmount(index: number, text: string) {
    setPay((current) => withAmount(current, index, text, payNow));
  }

  function chooseMethod(index: number, method: string) {
    // Which account the money lands in is mapped to the method in Settings, not chosen here.
    setRemovedMethod(null);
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
      const kept = current.filter((_, i) => i !== index);
      // Back to one payment: it covers the whole bill again, so drop any amount typed for the split.
      const next = kept.length === 1 ? [{ ...kept[0]!, amount: "" }] : kept;
      const amountsBefore = lineAmounts(current, payNow).filter((_, i) => i !== index);
      const amountsAfter = lineAmounts(next, payNow);
      // Cash received typed against an amount that has now moved is cleared.
      return next.map((line, i) =>
        amountsBefore[i] === amountsAfter[i] ? line : { ...line, tendered: "" },
      );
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

  /** The payments as they would be saved on the sale. */
  function records() {
    return pay.flatMap((line, index) => {
      const method = methods.find((candidate) => candidate.id === line.method);
      if (!method) return [];
      const given = method.code === CASH ? typedPaise(line.tendered) : null;
      return [
        {
          methodId: method.id,
          code: method.code,
          name: method.name,
          amount: amounts[index] ?? 0,
          ...(given === null ? {} : { tendered: given }),
        },
      ];
    });
  }

  return {
    records,
    customer,
    removedName,
    removedMethod,
    methodsNote,
    isCash,
    pay,
    amounts,
    remaining,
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
