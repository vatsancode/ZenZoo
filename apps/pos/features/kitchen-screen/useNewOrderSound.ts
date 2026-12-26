import { useEffect, useRef } from "react";
import { hasNewOrder } from "../../services/kitchen/boardRules";
import type { BoardState } from "../../services/kitchen/kitchenBoard";
import { playNewOrderSound, prepareNewOrderSound } from "../../services/sound/newOrderSound";

/**
 * Rings once when orders arrive for this screen. What is there when the screen opens doesn't count,
 * so it waits for the server's first answer; orders that arrive after an outage do.
 */
export function useNewOrderSound({ orders, answered }: BoardState, hidden: string[]): void {
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    // A failure is reported when it should play, and loading is tried again then.
    prepareNewOrderSound().catch(() => {});
  }, []);

  useEffect(() => {
    if (!answered) return;
    const before = seen.current;
    // Hidden orders too, so showing their category later doesn't ring for old ones.
    seen.current = new Set([...(before ?? []), ...orders.map((order) => order.id)]);
    if (before && hasNewOrder(orders, hidden, before)) void playNewOrderSound();
  }, [orders, answered]);
}
