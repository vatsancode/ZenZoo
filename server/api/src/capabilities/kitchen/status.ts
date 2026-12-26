/** What a kitchen order's saved times say about it. */

export type KitchenStatus = "new" | "preparing" | "ready" | "served" | "cancelled";

export interface OrderTimes {
  createdAt: Date;
  servedAt: Date | null;
  paidAt: Date | null;
  items: {
    startedAt: Date | null;
    doneAt: Date | null;
    cancelledAt: Date | null;
    servedAt: Date | null;
  }[];
}

const MINUTE = 60_000;
/** An order nobody marked as served goes away this long after it is both ready and paid. */
export const CLEAR_AFTER_MS = 30 * MINUTE;
/** A cancelled order stays on the kitchen screen this long, so the cook sees it. */
export const SHOW_CANCELLED_MS = 10 * MINUTE;
/** Whatever happened to its till, no order stays open longer than this. */
export const MAX_OPEN_MS = 24 * 60 * MINUTE;

export function kitchenStatus(order: OrderTimes): KitchenStatus {
  if (order.servedAt) return "served";
  const live = order.items.filter((item) => !item.cancelledAt);
  if (live.length === 0) return "cancelled";
  if (live.every((item) => item.servedAt)) return "served";
  if (live.every((item) => item.doneAt)) return "ready";
  return live.some((item) => item.startedAt) ? "preparing" : "new";
}

function latest(times: (Date | null)[]): number {
  return Math.max(...times.map((time) => time?.getTime() ?? 0));
}

/** Whether a tablet still shows the order. */
export function isOpen(order: OrderTimes, viewer: "till" | "kitchen", now: Date): boolean {
  const at = now.getTime();
  if (at - order.createdAt.getTime() > MAX_OPEN_MS) return false;
  const status = kitchenStatus(order);
  if (status === "served") return false;
  if (status === "cancelled") {
    const cancelledAt = latest(order.items.map((item) => item.cancelledAt));
    return viewer === "kitchen" && at - cancelledAt <= SHOW_CANCELLED_MS;
  }
  if (status !== "ready" || !order.paidAt) return true;
  // Cancelling the last item still cooking is what made some orders ready.
  const readyAt = latest(order.items.flatMap((item) => [item.doneAt, item.cancelledAt]));
  return at - Math.max(readyAt, order.paidAt.getTime()) <= CLEAR_AFTER_MS;
}
