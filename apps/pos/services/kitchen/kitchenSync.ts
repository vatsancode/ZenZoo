import { ApiError, apiGet, apiPost, apiPut } from "../api/client";
import {
  applyServerOrders,
  finishKitchenAction,
  forgetRefusedOrder,
  isClosed,
  nextKitchenAction,
  type KitchenOrder,
  type QueuedKitchenAction,
  type TableBillAction,
} from "../local-db/kitchenOrders";
import { readSentBills, saveTakenBack } from "../local-db/tableBills";
import {
  applyTableBills,
  reloadTableBills,
  tableBillsState,
  tellBilling,
  type TableBillsAnswer,
} from "../table-bills/tableBillStore";
import { createFollower, isRefusal } from "./follower";
import {
  kitchenState,
  loadKitchen,
  onKitchenWork,
  reloadKitchen,
  reportKitchenProblem,
  setKitchenEnabled,
  setKitchenStuck,
} from "./kitchenStore";

/**
 * Keeps this till's kitchen orders in step with the server: sends what the cashier did, one change
 * at a time and in order, then reads back what the kitchen did (follower.ts says when).
 *
 * Needs the till's pairing only, no PIN, so an order made while the internet was down still goes out.
 *
 * The bills that table tablets send to the counter go the same way, in the same queue
 * (docs/table-orders.md).
 */

// --- sending ----------------------------------------------------------------------------------------

const heldSeconds = (since: string) => Math.max(0, (Date.now() - new Date(since).getTime()) / 1000);

async function tellAboutBill(change: TableBillAction, createdAt: string): Promise<void> {
  const path = `/pos/table-bills/${change.billId}`;
  const { version } = change;
  if (change.action === "bill-send") {
    const { name, lines } = change;
    await apiPut(path, { version, name, lines, heldSeconds: heldSeconds(createdAt) });
  } else if (change.action === "bill-take-back") {
    await apiPost(`${path}/take-back`, { version });
  } else if (change.action === "bill-back") {
    await apiPost(`${path}/send-back`, { version, name: change.name, lines: change.lines });
  } else {
    await apiPost(`${path}/close`, { version, outcome: change.outcome, reason: change.reason });
  }
}

/** The bill opens on this tablet again, so nobody waits for a bill the counter will never see. */
async function takeRefusedBillBack(
  storeId: string,
  change: TableBillAction & { action: "bill-send" },
  why: string,
): Promise<void> {
  const bill = (await readSentBills(storeId)).find((one) => one.id === change.billId);
  if (!bill) return;
  await saveTakenBack(storeId, bill.id, bill.payload);
  await reloadTableBills();
  const message = `${change.name} was not sent to the counter. ${why}`;
  tellBilling({ kind: "refused", payload: bill.payload, message });
}

async function tellServer({ change, order, createdAt }: QueuedKitchenAction): Promise<void> {
  if (
    change.action === "bill-send" ||
    change.action === "bill-take-back" ||
    change.action === "bill-back" ||
    change.action === "bill-close"
  ) {
    await tellAboutBill(change, createdAt);
    return;
  }
  if (change.action === "bill") {
    const { name, paid } = change;
    await apiPut(`/pos/kitchen/bills/${change.billId}`, { name, paid });
    return;
  }
  const path = `/pos/kitchen/orders/${change.orderId}`;
  if (change.action === "served") {
    await apiPost(`${path}/served`, {});
  } else if (change.action === "serve-items") {
    await apiPost(`${path}/items/served`, { itemIds: change.itemIds });
  } else if (change.action === "cancel") {
    await apiPost(`${path}/cancel`, { itemIds: change.itemIds });
  } else if (order) {
    await apiPost("/pos/kitchen/orders", {
      id: order.id,
      billId: order.billId,
      billName: order.billName,
      number: order.number,
      heldSeconds: heldSeconds(createdAt),
      items: order.items.map(({ id, name, quantity, note, category }) => ({
        id,
        name,
        quantity,
        note,
        category: category ?? undefined,
      })),
    });
  }
}

async function sendAll(storeId: string): Promise<void> {
  for (;;) {
    const next = await nextKitchenAction(storeId);
    if (!next) return;
    try {
      await tellServer(next);
    } catch (error) {
      const tooLarge = error instanceof ApiError && error.status === 413;
      if (!isRefusal(error) && !tooLarge) throw error;
      const counterHasIt = ["BILL_TAKEN", "BILL_CLOSED"].includes(error.code ?? "");
      if (next.change.action === "bill-send" && !counterHasIt) {
        await takeRefusedBillBack(storeId, next.change, error.message);
      }
      if (next.change.action === "send") {
        await forgetRefusedOrder(next.change.orderId);
        await reloadKitchen();
        const which = next.order
          ? `${next.order.billName}, order ${next.order.number}`
          : "An order";
        reportKitchenProblem(`${which} was not sent. ${error.message}`);
        continue;
      }
      // Closed in the meantime. Reading the orders below shows how it stands.
      console.warn("[kitchen] the server refused a change:", next.change.action, error.message);
    }
    await finishKitchenAction(next.seq);
  }
}

// --- following the kitchen ------------------------------------------------------------------------

let paired = false;

async function round(): Promise<void> {
  const storeId = await loadKitchen();
  paired = storeId !== null;
  if (!storeId) return;
  await sendAll(storeId);
  const answer = await apiGet<{
    enabled: boolean;
    orders: KitchenOrder[];
    /** Left out by a server from before table orders. */
    tableBills?: TableBillsAnswer;
  }>("/pos/kitchen/orders");
  await applyServerOrders(storeId, answer.orders);
  setKitchenEnabled(answer.enabled);
  if (answer.tableBills) await applyTableBills(answer.tableBills);
}

/**
 * Runs `task` while no round is going on, and holds the next one until it is done. A round that began
 * before a bill was opened here knows nothing of it, and would undo it.
 */
let last: Promise<unknown> = Promise.resolve();
export function betweenRounds<T>(task: () => Promise<T>): Promise<T> {
  const result = last.then(task);
  last = result.catch(() => undefined);
  return result;
}

const follower = createFollower({
  round: () =>
    betweenRounds(round).finally(() =>
      Promise.all([reloadKitchen(), reloadTableBills()]).catch((error) =>
        console.error("[kitchen] could not reload:", error),
      ),
    ),
  // Only a till that uses the kitchen, or gets bills from the tables, keeps a connection open.
  wanted: () => {
    const { enabled, orders } = kitchenState();
    const { table, inUse } = tableBillsState();
    return paired && (table || inUse || enabled || orders.some((order) => !isClosed(order)));
  },
  onStuck: setKitchenStuck,
});

export const syncKitchen = follower.sync;

/** Runs for as long as the app is open. Safe to call again. */
export function startKitchenSync(): void {
  onKitchenWork(() => void syncKitchen());
  follower.start();
}
