import { apiGet, apiPost, apiPut } from "../api/client";
import {
  applyServerOrders,
  finishKitchenAction,
  forgetRefusedOrder,
  isClosed,
  nextKitchenAction,
  type KitchenOrder,
  type QueuedKitchenAction,
} from "../local-db/kitchenOrders";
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
 */

// --- sending ----------------------------------------------------------------------------------------

async function tellServer({ change, order, createdAt }: QueuedKitchenAction): Promise<void> {
  if (change.action === "bill") {
    const { name, paid } = change;
    await apiPut(`/pos/kitchen/bills/${change.billId}`, { name, paid });
    return;
  }
  const path = `/pos/kitchen/orders/${change.orderId}`;
  if (change.action === "served") {
    await apiPost(`${path}/served`, {});
  } else if (change.action === "cancel") {
    await apiPost(`${path}/cancel`, { itemIds: change.itemIds });
  } else if (order) {
    await apiPost("/pos/kitchen/orders", {
      id: order.id,
      billId: order.billId,
      billName: order.billName,
      number: order.number,
      heldSeconds: Math.max(0, (Date.now() - new Date(createdAt).getTime()) / 1000),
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
      if (!isRefusal(error)) throw error;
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
  const answer = await apiGet<{ enabled: boolean; orders: KitchenOrder[] }>("/pos/kitchen/orders");
  await applyServerOrders(storeId, answer.orders);
  setKitchenEnabled(answer.enabled);
}

const follower = createFollower({
  round: () =>
    round().finally(() =>
      reloadKitchen().catch((error) => console.error("[kitchen] could not reload:", error)),
    ),
  // Only a till that uses the kitchen keeps a connection open.
  wanted: () => {
    const { enabled, orders } = kitchenState();
    return paired && (enabled || orders.some((order) => !isClosed(order)));
  },
  onStuck: setKitchenStuck,
});

export const syncKitchen = follower.sync;

/** Runs for as long as the app is open. Safe to call again. */
export function startKitchenSync(): void {
  onKitchenWork(() => void syncKitchen());
  follower.start();
}
