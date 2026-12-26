import { ApiError, NetworkError, disconnectTablet } from "../../services/api/client";
import {
  getPairedTill,
  isKitchen,
  isTable,
  type PairedTill,
} from "../../services/api/deviceSession";
import { boardWaiting, syncBoard } from "../../services/kitchen/kitchenBoard";
import { syncKitchen } from "../../services/kitchen/kitchenSync";
import { isClosed, readKitchenOrders } from "../../services/local-db/kitchenOrders";
import { readSentBills } from "../../services/local-db/tableBills";
import { queueSummary } from "../../services/local-db/outbox";
import { uploadNow } from "../../services/sync/salesUpload";
import { loadSavedBills } from "../billing/savedBills";

export type DisconnectResult = { ok: true } | { ok: false; error: string };

const count = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** Why this tablet can't be let go yet, after trying to send what waits. Null when it can. */
async function unfinished(tablet: PairedTill): Promise<string | null> {
  if (isKitchen(tablet)) {
    await syncBoard();
    return boardWaiting() > 0
      ? "Some changes haven't reached the server yet. Check the internet and try again."
      : null;
  }

  const { bills } = await loadSavedBills(tablet.storeId);
  if (bills.length > 0) {
    const how = isTable(tablet) ? "Send or void" : "Pay or void";
    return `${how} ${count(bills.length, "open bill", "open bills")} first.`;
  }
  // Sales left from when a table tablet was a till can only go out once it is one again.
  if (!isTable(tablet)) {
    await uploadNow();
    const { waiting } = await queueSummary();
    if (waiting > 0) {
      return `${count(waiting, "sale hasn't", "sales haven't")} reached the server yet. Check the internet and try again.`;
    }
  }
  await syncKitchen();
  const sent = await readSentBills(tablet.storeId);
  if (sent.some((bill) => bill.pending)) {
    return "A bill hasn't reached the counter yet. Check the internet and try again.";
  }
  // One that waits or is being charged no longer needs this tablet.
  if (sent.some((bill) => bill.status === "returned" || bill.status === "taken")) {
    return "The counter sent a bill back. Open it and finish it first.";
  }
  const { orders, queued } = await readKitchenOrders(tablet.storeId);
  if (orders.some((order) => !isClosed(order))) return "Mark all kitchen orders as served first.";
  if (queued > 0) {
    return "Some kitchen changes haven't reached the server yet. Check the internet and try again.";
  }
  return null;
}

/**
 * Lets this tablet go, so it can be paired again as any kind of tablet of any store. Refused
 * while something on it is unfinished: another pairing would not send it. The app then goes to
 * pairing by itself (onPairingEnded).
 */
export async function disconnect(): Promise<DisconnectResult> {
  try {
    const tablet = await getPairedTill();
    if (!tablet) return { ok: true };
    const reason = await unfinished(tablet);
    if (reason) return { ok: false, error: reason };
    await disconnectTablet();
    return { ok: true };
  } catch (error) {
    // Switched off in Admin meanwhile, or an earlier try whose answer was lost: it is done.
    if (!(await getPairedTill().catch(() => true))) return { ok: true };
    if (error instanceof NetworkError || error instanceof ApiError) {
      return { ok: false, error: error.message };
    }
    console.error("[pairing] could not disconnect:", error);
    return { ok: false, error: "Couldn't disconnect this tablet. Please try again." };
  }
}
