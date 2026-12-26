import { apiGet, apiPost, apiPut } from "../api/client";
import { getPairedTill, isKitchen } from "../api/deviceSession";
import { readDeviceSetting, saveDeviceSetting } from "../local-db/deviceSettings";
import type { KitchenOrder } from "../local-db/kitchenOrders";
import { applyChange, type BoardChange, type Category } from "./boardRules";
import { createFollower, isRefusal } from "./follower";

/**
 * The kitchen screen's orders (docs/kitchen-orders.md). A tap shows at once and is sent after; what
 * is still to be sent, the last orders seen and the filter are kept on the tablet, so nothing is
 * lost while the internet is down or when the app is closed.
 */
export interface BoardState {
  /** False until the tablet's own copy has been read. */
  loaded: boolean;
  /** The server has told its orders since the app was opened. */
  answered: boolean;
  /** The store sends orders to its kitchen. */
  enabled: boolean;
  /** Oldest first, with this screen's own taps already in them. */
  orders: KitchenOrder[];
  /** The store's menu categories. */
  categories: Category[];
  /** Categories this screen leaves out. Hidden ones, so that a new category shows by itself. */
  hidden: string[];
  /** The server can't be reached: new orders don't arrive. */
  stuck: boolean;
  /** Add to this tablet's clock to get the server's. */
  clockOffset: number;
}

interface Saved {
  deviceId: string;
  enabled: boolean;
  orders: KitchenOrder[];
  categories: Category[];
  hidden: string[];
  changes: BoardChange[];
  clockOffset: number;
}

const SETTING = "kitchen_board";

const EMPTY: BoardState = {
  loaded: false,
  answered: false,
  enabled: true,
  orders: [],
  categories: [],
  hidden: [],
  stuck: false,
  clockOffset: 0,
};

let deviceId: string | null = null;
let state: BoardState = EMPTY;
/** The orders as the server last told them, and the taps it hasn't heard, oldest first. */
let known: KitchenOrder[] = [];
let changes: BoardChange[] = [];

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeBoard(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The same object until something changes. */
export function boardState(): BoardState {
  return state;
}

function publish(next: Partial<BoardState> = {}): void {
  state = { ...state, ...next, orders: changes.reduce(applyChange, known) };
  listeners.forEach((listener) => listener());
}

function save(): void {
  if (deviceId === null) return;
  const { enabled, categories, hidden, clockOffset } = state;
  const saved: Saved = {
    deviceId,
    enabled,
    orders: known,
    categories,
    hidden,
    changes,
    clockOffset,
  };
  // The screen carries on from memory; the next change saves everything again.
  saveDeviceSetting(SETTING, saved).catch((error) =>
    console.error("[kitchen] could not save the board:", error),
  );
}

/** False on a tablet that is not a kitchen screen. */
async function load(): Promise<boolean> {
  const tablet = await getPairedTill();
  if (!tablet || !isKitchen(tablet)) return false;
  if (tablet.deviceId === deviceId) return true;
  const saved = await readDeviceSetting<Saved>(SETTING).catch((error) => {
    console.error("[kitchen] could not read the saved board:", error);
    return null;
  });
  // Another pairing's orders are not this one's.
  const own = saved?.deviceId === tablet.deviceId ? saved : null;
  deviceId = tablet.deviceId;
  known = own?.orders ?? [];
  changes = own?.changes ?? [];
  publish({
    ...EMPTY,
    loaded: true,
    enabled: own?.enabled ?? true,
    categories: own?.categories ?? [],
    hidden: own?.hidden ?? [],
    clockOffset: own?.clockOffset ?? 0,
  });
  return true;
}

// --- the server -------------------------------------------------------------------------------------

function send(change: BoardChange): Promise<KitchenOrder> {
  const path = `/pos/kitchen/orders/${change.orderId}`;
  if (change.action === "tick") {
    return apiPut(`${path}/items/${change.itemIds[0]}`, { done: change.done });
  }
  return apiPost(`${path}/${change.action}`, { itemIds: change.itemIds });
}

async function round(): Promise<void> {
  if (!(await load())) return;
  for (;;) {
    const next = changes[0];
    if (!next) break;
    try {
      const order = await send(next);
      known = known.map((one) => (one.id === order.id ? order : one));
    } catch (error) {
      if (!isRefusal(error)) throw error;
      // Served or cancelled in the meantime. Reading the orders below shows how it stands.
      console.warn("[kitchen] the server refused a change:", next.action, error.message);
    }
    changes = changes.slice(1);
    publish();
    save();
  }
  const answer = await apiGet<{
    enabled: boolean;
    now: string;
    orders: KitchenOrder[];
    categories?: Category[];
  }>("/pos/kitchen/orders");
  known = answer.orders;
  publish({
    answered: true,
    enabled: answer.enabled,
    categories: answer.categories ?? state.categories,
    clockOffset: new Date(answer.now).getTime() - Date.now(),
  });
  save();
}

const follower = createFollower({
  round,
  wanted: () => deviceId !== null,
  onStuck: (stuck) => {
    if (stuck !== state.stuck) publish({ stuck });
  },
});

export const syncBoard = follower.sync;

/** Taps the server hasn't heard yet. */
export const boardWaiting = () => changes.length;

/** Follows the orders while the kitchen screen is open. Returns what ends it. */
export function startBoard(): () => void {
  follower.start();
  return follower.stop;
}

// --- what the cook does -------------------------------------------------------------------------------

/** Start preparing, tick or untick, or mark ready: only ever the dishes this screen shows. */
export function changeOrder(change: BoardChange): void {
  if (change.itemIds.length === 0) return;
  changes = [...changes, change];
  publish();
  save();
  void syncBoard();
}

export function hideCategories(hidden: string[]): void {
  publish({ hidden });
  save();
}

/** For tests: forgets everything in memory, as closing the app would. */
export function resetBoardForTests(): void {
  deviceId = null;
  known = [];
  changes = [];
  state = EMPTY;
}
