import { useSyncExternalStore } from "react";
import { daysAgo, SEED_SALES, type Sale, type SaleReturn } from "./salesData";

// One shared copy of the sales, so a return or cancellation made on the detail screen shows on the
// list straight away. UI-stage mock: replaced by the till's local database that sync keeps.

let sales: Sale[] = SEED_SALES;
const listeners = new Set<() => void>();

function set(next: Sale[]) {
  sales = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => sales;

export function useSalesList(): Sale[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** One sale by id; undefined when there is no such sale. */
export function useSale(id: string): Sale | undefined {
  return useSalesList().find((sale) => sale.id === id);
}

export function cancelSale(id: string, reason: string) {
  set(
    sales.map((sale) =>
      sale.id === id ? { ...sale, voided: true, voidReason: reason.trim() } : sale,
    ),
  );
}

export interface ReturnDraft {
  reason: string;
  /** Units coming back, by sale line id. */
  quantities: Record<string, number>;
  value: number;
  refund: SaleReturn["refund"];
}

/** Records a return and gives it the next RET number. Returns the saved return. */
export function addReturn(id: string, draft: ReturnDraft): SaleReturn | null {
  const sale = sales.find((item) => item.id === id);
  if (!sale) return null;
  const count = sales.reduce((sum, item) => sum + (item.returns?.length ?? 0), 0);
  const saved: SaleReturn = {
    id: `ret-${count + 1}`,
    number: `RET-${String(count + 1).padStart(4, "0")}`,
    date: daysAgo(0),
    reason: draft.reason,
    items: sale.lines
      .filter((line) => (draft.quantities[line.id] ?? 0) > 0)
      .map((line) => ({
        lineId: line.id,
        name: line.name,
        quantity: draft.quantities[line.id] ?? 0,
      })),
    value: draft.value,
    refund: draft.refund,
  };
  set(
    sales.map((item) =>
      item.id === id
        ? {
            ...item,
            returns: [...(item.returns ?? []), saved],
            lines: item.lines.map((line) => ({
              ...line,
              returned: line.returned + (draft.quantities[line.id] ?? 0),
            })),
          }
        : item,
    ),
  );
  return saved;
}
