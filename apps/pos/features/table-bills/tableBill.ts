// Turns bills into what goes between the tables and the counter, and back (docs/table-orders.md).
import type { BillToSend, SentBill } from "../../services/local-db/tableBills";
import type { NameInUse, TableBill } from "../../services/table-bills/tableBillStore";
import { billLabel, type PosBill } from "../billing/bill";
import type { KitchenLabel } from "../kitchen/kitchenView";

/** The server cuts longer notes, and a whole bill has to fit in one request. */
const MAX_NOTE = 200;

const linesOf = (bill: PosBill) =>
  bill.lines.map(({ id, itemId, variantId, name, unitPrice, quantity, note }) => ({
    id,
    itemId,
    variantId,
    name,
    unitPrice,
    quantity,
    note: note.slice(0, MAX_NOTE),
  }));

/** A table's bill as it goes to the counter, and as this tablet keeps it meanwhile. */
export function toCounter(bill: PosBill): { send: BillToSend; payload: string } {
  const version = (bill.sentVersion ?? 0) + 1;
  // A discount can only be left from when this tablet was a till; giving one is up to the counter.
  const kept: PosBill = { ...bill, sentVersion: version, discountText: "" };
  return {
    send: { id: bill.id, version, name: billLabel(bill), lines: linesOf(bill) },
    payload: JSON.stringify(kept),
  };
}

export const savedBill = (payload: string): PosBill => JSON.parse(payload) as PosBill;

/** The bill to go on with after taking it back: the counter may have taken dishes off. */
export function backAtTable(payload: string, now: TableBill): string {
  // No name: the server never had this one, so what is on this tablet is all there is.
  if (now.name === "") return payload;
  return JSON.stringify({ ...savedBill(payload), name: now.name, lines: now.lines });
}

/** A table's bill as the counter works on it. */
export function atCounter(bill: TableBill): string {
  const opened: PosBill = {
    id: bill.id,
    number: 0,
    name: bill.name,
    defaultLabel: bill.name,
    source: "table",
    table: { tablet: bill.table.name, version: bill.version },
    lines: bill.lines,
    discountText: "",
    discountKind: "percent",
  };
  return JSON.stringify(opened);
}

export function toTable(bill: PosBill): BillToSend {
  const version = bill.table?.version ?? 1;
  return { id: bill.id, version, name: billLabel(bill), lines: linesOf(bill) };
}

/** Where a table's bill is, for its tab and its page. */
export function sentLabel(bill: SentBill, stuck: boolean): KitchenLabel {
  if (bill.pending) {
    return stuck
      ? { text: "Not sent yet", color: "warning" }
      : { text: "Sending", color: "inkMuted" };
  }
  if (bill.status === "open") return { text: "Being charged", color: "accent" };
  if (bill.status === "waiting") return { text: "At the counter", color: "accent" };
  return { text: "Sent back", color: "warning" };
}

/** Who else has an open bill under this name, or null. "Table 4" and "table  4" are the same. */
export function nameTakenBy(
  name: string,
  billId: string,
  here: { id: string; label: string }[],
  elsewhere: NameInUse[],
): string | null {
  const plain = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();
  const wanted = plain(name);
  if (!wanted) return null;
  if (here.some((bill) => bill.id !== billId && plain(bill.label) === wanted)) return "this tablet";
  return elsewhere.find((bill) => plain(bill.name) === wanted)?.tablet ?? null;
}
