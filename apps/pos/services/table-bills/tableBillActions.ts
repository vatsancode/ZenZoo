import { getPairedTill } from "../api/deviceSession";
import { reloadKitchen } from "../kitchen/kitchenStore";
import { betweenRounds, syncKitchen } from "../kitchen/kitchenSync";
import {
  saveChargedByHand,
  saveGivenBack,
  saveOpenedBill,
  saveSentBill,
  saveTakenBack,
  type BillToSend,
  type SentBill,
} from "../local-db/tableBills";
import {
  askToOpen,
  askToTakeBack,
  reloadTableBills,
  whyNot,
  type OpenedBill,
  type TableBill,
} from "./tableBillStore";

/** What the waiter and the cashier do with a table's bill (docs/table-orders.md). */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const NOT_SAVED = "That was not saved on this tablet. Try again.";

/** Saves one step on this tablet, shows it, and has the server told. */
async function step(write: (storeId: string) => Promise<void>): Promise<Result> {
  try {
    const tablet = await getPairedTill();
    if (!tablet) return { ok: false, error: NOT_SAVED };
    await write(tablet.storeId);
  } catch (error) {
    console.error("[table-bills] could not save a step:", error);
    return { ok: false, error: NOT_SAVED };
  }
  await refresh();
  void syncKitchen();
  return { ok: true };
}

/** The step itself is saved by now: a screen that can't be refreshed catches up at the next round. */
async function refresh(): Promise<void> {
  await Promise.all([reloadKitchen(), reloadTableBills()]).catch((error) =>
    console.error("[table-bills] could not reload:", error),
  );
}

// --- table tablet -----------------------------------------------------------------------------------

/** Works offline: the bill then waits here until the server can be reached. */
export const sendBillToCounter = (bill: BillToSend, payload: string) =>
  step((storeId) => saveSentBill(storeId, bill, payload));

export const billChargedByHand = (bill: SentBill) =>
  step((storeId) => saveChargedByHand(storeId, bill.id, bill.version));

const MAYBE_THERE =
  "No internet, so the counter may already have this bill. Ask them, or try again.";

/**
 * Gets a sent bill back to change it. `rebuild` makes the bill to save from what the server has of it:
 * the counter may have taken dishes off.
 */
export async function takeBackBill(
  bill: SentBill,
  rebuild: (payload: string, now: TableBill) => string,
): Promise<Result<{ payload: string }>> {
  // Between rounds, so that no copy of the bill is on its way meanwhile.
  return betweenRounds(async () => {
    let payload: string;
    try {
      payload = rebuild(bill.payload, await askToTakeBack(bill.id, bill.version));
    } catch (error) {
      return { ok: false, error: whyNot(error, MAYBE_THERE) };
    }
    const saved = await step((storeId) => saveTakenBack(storeId, bill.id, payload));
    return saved.ok ? { ok: true, payload } : saved;
  });
}

// --- counter till -----------------------------------------------------------------------------------

/** Opens a table's bill here, once the server says that no other till has it. */
export async function openTableBill(
  billId: string,
  build: (bill: TableBill) => string,
): Promise<Result<{ payload: string }>> {
  const result = await betweenRounds(async (): Promise<Result<{ payload: string }>> => {
    let opened: OpenedBill;
    try {
      opened = await askToOpen(billId);
    } catch (error) {
      return { ok: false, error: whyNot(error, "No internet, so this bill can't be opened now.") };
    }
    const { id, version, orders } = opened;
    const payload = build(opened);
    const saved = await step((storeId) =>
      saveOpenedBill(storeId, { id, version, payload }, orders),
    );
    return saved.ok ? { ok: true, payload } : saved;
  });
  // Another till was quicker, most likely: show the list as it is now.
  if (!result.ok) void syncKitchen();
  return result;
}

/** Works offline: this till can't charge it any more, and the table gets it once there is internet. */
export const giveBillBack = (bill: BillToSend) => step((storeId) => saveGivenBack(storeId, bill));
