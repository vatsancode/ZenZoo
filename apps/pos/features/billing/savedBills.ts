import { readOpenBills, writeOpenBills } from "../../services/local-db/openBills";
import { isBlank, type PosBill } from "./bill";

export interface SavedBills {
  storeId: string;
  bills: PosBill[];
  activeId: string | null;
}

/** The bills left open on this till. Empty when there is nothing on any of them. */
export async function loadSavedBills(storeId: string): Promise<SavedBills> {
  const stored = await readOpenBills(storeId);
  const bills = stored.bills.flatMap((row) => {
    try {
      const bill = JSON.parse(row.payload) as PosBill;
      if (Array.isArray(bill.lines)) return [bill];
    } catch {
      // Reported below, and left on the tablet.
    }
    console.error("[billing] could not read an open bill:", row.id);
    return [];
  });
  const nothingLeft = bills.every(isBlank);
  if (nothingLeft && bills.length > 0) {
    // Billing starts with a new blank bill, so these would pile up as empty tabs beside it.
    await writeOpenBills({
      storeId,
      changed: [],
      removedIds: bills.map((bill) => bill.id),
      activeId: "",
    }).catch((error) => console.error("[billing] could not clear the empty bills:", error));
  }
  return {
    storeId,
    bills: nothingLeft ? [] : bills,
    activeId: stored.activeId,
  };
}

const RETRY_MS = 3000;

/**
 * Keeps the open bills on the tablet in step with the ones on screen. Only what changed is written,
 * one write at a time; changes made meanwhile (typing a note) go together in the next one. A failed
 * write is tried again until it works, and `onProblem` is told once each time saving starts to fail.
 */
export function keepBillsSaved(storeId: string, onProblem: () => void) {
  let stored = new Map<string, PosBill>();
  let storedActiveId: string | null = null;
  let wanted: { bills: PosBill[]; activeId: string } | null = null;
  let running = false;
  let failing = false;
  let stopped = false;

  async function run() {
    if (running) return;
    running = true;
    while (wanted) {
      const { bills, activeId } = wanted;
      wanted = null;
      const changed = bills.filter((bill) => stored.get(bill.id) !== bill);
      const removedIds = [...stored.keys()].filter((id) => !bills.some((bill) => bill.id === id));
      if (changed.length === 0 && removedIds.length === 0 && activeId === storedActiveId) continue;
      try {
        await writeOpenBills({
          storeId,
          changed: changed.map((bill) => ({ id: bill.id, payload: JSON.stringify(bill) })),
          removedIds,
          activeId,
        });
        stored = new Map(bills.map((bill) => [bill.id, bill]));
        storedActiveId = activeId;
        failing = false;
      } catch (error) {
        console.error("[billing] could not save the open bills:", error);
        if (!failing) onProblem();
        failing = true;
        if (stopped) break;
        wanted ??= { bills, activeId };
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
        if (stopped) break;
      }
    }
    running = false;
  }

  return {
    /** What is on the tablet already, as loaded. */
    startFrom(bills: PosBill[]) {
      stored = new Map(bills.map((bill) => [bill.id, bill]));
    },
    save(bills: PosBill[], activeId: string) {
      stopped = false;
      wanted = { bills, activeId };
      void run();
    },
    /** Billing closed: a failed write is not tried again, as it could undo what is saved later. */
    stop() {
      stopped = true;
    },
  };
}
