import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Ticket } from "../../services/kitchen/boardRules";
import {
  boardState,
  startBoard,
  subscribeBoard,
  type BoardState,
} from "../../services/kitchen/kitchenBoard";

/** The kitchen's orders, followed for as long as the screen is open. */
export function useBoard(): BoardState {
  useEffect(() => startBoard(), []);
  return useSyncExternalStore(subscribeBoard, boardState, boardState);
}

/** As long as the server shows a cancelled order (its SHOW_CANCELLED_MS). */
const SHOW_CANCELLED_MS = 10 * 60_000;

/**
 * Without the tickets cancelled a while ago. The server takes a whole cancelled order away itself;
 * this is for one whose other dishes are still being made in another kitchen.
 */
export function useWithoutOldCancelled(tickets: Ticket[], now: number): Ticket[] {
  const since = useRef(new Map<string, number>());
  return tickets.filter(({ cancelled, order }) => {
    if (!cancelled) {
      since.current.delete(order.id);
      return true;
    }
    if (!since.current.has(order.id)) since.current.set(order.id, now);
    return now - since.current.get(order.id)! < SHOW_CANCELLED_MS;
  });
}

const CLOCK_MS = 5_000;

/** The time now, moving every few seconds: fine enough for a clock and waiting times in minutes. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}
