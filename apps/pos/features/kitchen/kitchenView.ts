// What the till shows about its kitchen orders, worked out from the orders themselves.
import type { ColorTokens } from "@zenzoo/design-tokens";
import { isClosed, type SavedKitchenOrder } from "../../services/local-db/kitchenOrders";

type Orders = SavedKitchenOrder[];

/** The lines of a bill the kitchen has, served ones included. A cancelled line isn't one of them. */
export function sentLineIds(orders: Orders, billId: string): Set<string> {
  return new Set(
    orders
      .filter((order) => order.billId === billId)
      .flatMap((order) => order.items.filter((item) => !item.cancelled).map((item) => item.id)),
  );
}

/**
 * The app may have closed after an item was cancelled and before it was off its bill. Such a line
 * would look as if it was never sent, and be charged.
 */
export function withoutCancelled<Bill extends { id: string; lines: { id: string }[] }>(
  bills: Bill[],
  orders: Orders,
): Bill[] {
  const cancelled = new Set(
    orders.flatMap((order) => order.items.filter((item) => item.cancelled).map((item) => item.id)),
  );
  return bills.map((bill) =>
    bill.lines.some((line) => cancelled.has(line.id))
      ? { ...bill, lines: bill.lines.filter((line) => !cancelled.has(line.id)) }
      : bill,
  );
}

/** A bill's orders that are not served or cancelled yet. */
export function openOrdersOf(orders: Orders, billId: string): Orders {
  return orders.filter((order) => order.billId === billId && !isClosed(order));
}

export interface KitchenLabel {
  text: string;
  color: keyof Pick<ColorTokens, "accent" | "warning" | "success" | "inkMuted">;
}

const liveItems = (orders: Orders) =>
  orders.flatMap((order) => order.items.filter((item) => !item.cancelled));

/**
 * "1 of 2 ready", or null when none or all of them are. Once some dishes are out, what waits to be
 * served and what was: "1 ready · 1 of 3 served".
 */
export function progressOf(orders: Orders): string | null {
  const items = liveItems(orders);
  const served = items.filter((item) => item.served).length;
  if (served > 0) {
    const ready = items.filter((item) => item.done && !item.served).length;
    return `${ready > 0 ? `${ready} ready · ` : ""}${served} of ${items.length} served`;
  }
  const done = items.filter((item) => item.done).length;
  return done > 0 && done < items.length ? `${done} of ${items.length} ready` : null;
}

export function orderLabel(order: SavedKitchenOrder, stuck: boolean): KitchenLabel {
  if (order.status === "served") return { text: "Served", color: "inkMuted" };
  if (order.waiting) {
    return stuck
      ? { text: "Waiting for internet", color: "warning" }
      : { text: "Sending", color: "inkMuted" };
  }
  if (order.status === "ready") return { text: "Ready", color: "success" };
  if (order.status === "preparing") return { text: "Preparing", color: "warning" };
  return { text: "Sent", color: "accent" };
}

/**
 * One label for a whole bill, for its tab: what needs the cashier first. Null when the kitchen has
 * nothing of it left to do.
 */
export function billLabelFrom(open: Orders, stuck: boolean): KitchenLabel | null {
  const pick = (find: (order: SavedKitchenOrder) => boolean) => {
    const order = open.find(find);
    return order ? orderLabel(order, stuck) : null;
  };
  const unsent = stuck ? pick((order) => order.waiting) : null;
  if (unsent) return unsent;
  const ready = pick((order) => order.status === "ready");
  if (ready) return ready;
  const progress = progressOf(open);
  if (progress) return { text: progress, color: "warning" };
  return pick((order) => order.status === "preparing") ?? pick(() => true);
}

export interface ServingBill {
  billId: string;
  name: string;
  paid: boolean;
  orders: Orders;
}

/** Bills that are no longer open on this till but still have food to serve: paid ones, mostly. */
export function billsToServe(orders: Orders, openBillIds: string[]): ServingBill[] {
  const bills = new Map<string, ServingBill>();
  for (const order of orders) {
    if (isClosed(order) || openBillIds.includes(order.billId)) continue;
    const bill = bills.get(order.billId);
    if (bill) bill.orders.push(order);
    else {
      bills.set(order.billId, {
        billId: order.billId,
        name: order.billName,
        paid: order.paid,
        orders: [order],
      });
    }
  }
  return [...bills.values()];
}
