// What a tap on the kitchen screen does to an order, and what a filtered screen shows of one.
import { statusOf, type KitchenItem, type KitchenOrder } from "../local-db/kitchenOrders";

export interface Category {
  id: string;
  name: string;
}

export type BoardChange =
  | { action: "start" | "ready"; orderId: string; itemIds: string[] }
  | { action: "tick"; orderId: string; itemIds: [string]; done: boolean };

/** The orders with one tap in them, exactly as the server will have them. */
export function applyChange(orders: KitchenOrder[], change: BoardChange): KitchenOrder[] {
  return orders.map((order) => {
    if (order.id !== change.orderId) return order;
    const items = order.items.map((item) => {
      if (item.cancelled || !change.itemIds.includes(item.id)) return item;
      if (change.action === "start") return { ...item, started: true };
      if (item.served) return item;
      const done = change.action === "tick" ? change.done : true;
      return { ...item, started: item.started || done, done };
    });
    return { ...order, items, status: statusOf({ ...order, items }) };
  });
}

export type Column = "new" | "preparing" | "ready";

export interface Ticket {
  order: KitchenOrder;
  /** Where this screen's own dishes stand: another kitchen may still be cooking the rest. */
  column: Column;
  items: KitchenItem[];
  /** Dishes of this order the filter leaves out. */
  elsewhere: number;
  /** Every dish shown here was cancelled. */
  cancelled: boolean;
}

/**
 * What this screen shows of an order, or null when all of it is another kitchen's or already served.
 * A dish without a category always shows: better in two kitchens than in none.
 */
export function ticketFor(order: KitchenOrder, hidden: string[]): Ticket | null {
  const items = order.items.filter((item) => !item.category || !hidden.includes(item.category.id));
  if (items.length === 0) return null;
  const status = statusOf({ status: "new", items });
  if (status === "served") return null;
  const cancelled = status === "cancelled";
  const started = items.some((item) => item.started);
  return {
    order,
    items,
    cancelled,
    column: status === "ready" ? "ready" : started ? "preparing" : "new",
    elsewhere: order.items.filter((item) => !item.cancelled && !items.includes(item)).length,
  };
}

/** Whether an order the screen hasn't had before has something for this kitchen to start on. */
export function hasNewOrder(orders: KitchenOrder[], hidden: string[], seen: Set<string>): boolean {
  return orders.some((order) => {
    if (seen.has(order.id)) return false;
    const ticket = ticketFor(order, hidden);
    return ticket !== null && ticket.column === "new" && !ticket.cancelled;
  });
}

/** Not ready after this long: its time turns red. */
export const LATE_AFTER_MIN = 15;

export function minutesSince(sentAt: string, now: number): number {
  return Math.max(0, Math.floor((now - new Date(sentAt).getTime()) / 60_000));
}

export function waitLabel(minutes: number): string {
  if (minutes < 1) return "Now";
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest > 0 ? ` ${rest} min` : ""}`;
}
