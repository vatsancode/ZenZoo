/**
 * Stand-ins for a held sale's missing item or payment method (docs/needs-attention-actions.md,
 * B1-B3). A held sale was never saved, so choosing a stand-in isn't editing a sale: the till's copy
 * is kept as sent, and only the copy that is tried again carries the swap.
 */

export interface Swap {
  /** The id the till sent. */
  from: string;
  /** The store's item or method to use instead. */
  to: string;
}

export interface HeldSwaps {
  items?: Swap[];
  methods?: Swap[];
}

type Row = Record<string, unknown>;

const rows = (value: unknown): Row[] =>
  (Array.isArray(value) ? value : []).filter(
    (row): row is Row => typeof row === "object" && row !== null,
  );

/**
 * A copy of the held sale's payload with each chosen stand-in in place. Returns the reason instead
 * when a swap names something the sale doesn't have, or the same thing twice.
 */
export function applySwaps(
  payload: unknown,
  swaps: HeldSwaps,
): { payload: Row } | { problem: string } {
  const sale = (typeof payload === "object" && payload !== null ? payload : {}) as Row;
  const lines = rows(sale.lines);
  const payments = rows(sale.payments);

  const map = (list: Swap[] | undefined, present: Set<unknown>, what: string) => {
    const byFrom = new Map<string, string>();
    for (const swap of list ?? []) {
      if (!present.has(swap.from)) return `That ${what} isn't on this sale.`;
      if (byFrom.has(swap.from)) return `The same ${what} was chosen twice.`;
      byFrom.set(swap.from, swap.to);
    }
    return byFrom;
  };

  const items = map(swaps.items, new Set(lines.map((line) => line.variantId)), "item");
  if (typeof items === "string") return { problem: items };
  const methods = map(swaps.methods, new Set(payments.map((p) => p.methodId)), "payment method");
  if (typeof methods === "string") return { problem: methods };

  return {
    payload: {
      ...sale,
      lines: lines.map((line) => {
        const to = items.get(line.variantId as string);
        return to ? { ...line, variantId: to } : line;
      }),
      payments: payments.map((payment) => {
        const to = methods.get(payment.methodId as string);
        return to ? { ...payment, methodId: to } : payment;
      }),
    },
  };
}
