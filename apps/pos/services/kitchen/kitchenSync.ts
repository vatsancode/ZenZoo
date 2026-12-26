import NetInfo from "@react-native-community/netinfo";
import { AppState } from "react-native";
import { ApiError, apiGet, apiPost, apiPut, NetworkError, openEvents } from "../api/client";
import {
  applyServerOrders,
  finishKitchenAction,
  forgetRefusedOrder,
  isClosed,
  nextKitchenAction,
  type KitchenOrder,
  type QueuedKitchenAction,
} from "../local-db/kitchenOrders";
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
 * at a time and in order, then reads back what the kitchen did. The server says when to look
 * (openEvents); looking once a minute covers a connection that died unnoticed.
 *
 * Needs the till's pairing only, no PIN, so an order made while the internet was down still goes out.
 */

const TICK_MS = 60_000;
const FIRST_RETRY_MS = 2_000;
const LAST_RETRY_MS = 30_000;

/** 2s, 4s, 8s... up to 30 seconds, varied so that a shop's tills don't all return together. */
function retryDelay(failures: number): number {
  const base = Math.min(FIRST_RETRY_MS * 2 ** Math.max(failures - 1, 0), LAST_RETRY_MS);
  return Math.round(base * (0.75 + Math.random() * 0.5));
}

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

/** Our server understood and said no: asking again gets the same answer. */
function isRefusal(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    error.code !== undefined &&
    [400, 403, 404, 409].includes(error.status)
  );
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

// --- one round: send, then read -----------------------------------------------------------------------

let running = false;
let askedAgain = false;
let failures = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

async function round(): Promise<void> {
  const storeId = await loadKitchen();
  paired = storeId !== null;
  if (!storeId) return;
  await sendAll(storeId);
  const answer = await apiGet<{ enabled: boolean; orders: KitchenOrder[] }>("/pos/kitchen/orders");
  await applyServerOrders(storeId, answer.orders);
  setKitchenEnabled(answer.enabled);
}

/** Sends and reads now, or once more after the round that is running. */
export async function syncKitchen(): Promise<void> {
  if (running) {
    askedAgain = true;
    return;
  }
  running = true;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  let failed: unknown = null;
  do {
    askedAgain = false;
    failed = null;
    try {
      await round();
    } catch (error) {
      failed = error;
    }
    await reloadKitchen().catch((error) => console.error("[kitchen] could not reload:", error));
  } while (askedAgain && !failed);
  running = false;

  if (!failed) {
    failures = 0;
    setKitchenStuck(false);
    if (wanted()) connect();
    else disconnect();
    return;
  }
  if (!(failed instanceof NetworkError || failed instanceof ApiError)) {
    console.error("[kitchen] a round failed:", failed);
  }
  failures += 1;
  setKitchenStuck(true);
  // With nothing of its own to send or follow, the till just looks again at the next tick.
  if (!wanted()) return;
  const asked = failed instanceof ApiError ? (failed.retryAfterSeconds ?? 0) * 1000 : 0;
  retryTimer = setTimeout(() => void syncKitchen(), Math.max(asked, retryDelay(failures)));
}

// --- being told when to look ----------------------------------------------------------------------------

let active = true;
let paired = false;
let connected = false;
let close: (() => void) | null = null;
/** The connection that counts; an earlier one that is still opening is closed as soon as it is. */
let latest: object | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
/** Connections in a row that ended without a word from the server. */
let silentEnds = 0;

/** Only a till that uses the kitchen keeps a connection open, and only while the app is in use. */
function wanted(): boolean {
  const { enabled, orders } = kitchenState();
  return active && paired && (enabled || orders.some((order) => !isClosed(order)));
}

function connect(): void {
  if (connected || reconnectTimer) return;
  connected = true;
  const opening = {};
  latest = opening;
  const ended = () => {
    if (latest !== opening) return;
    connected = false;
    close = null;
    silentEnds += 1;
    // Looks first: that says whether the server can be reached, and connects again if so.
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      void syncKitchen();
    }, retryDelay(silentEnds));
  };
  const told = () => {
    silentEnds = 0;
    void syncKitchen();
  };
  openEvents("/pos/kitchen/events", told, ended)
    .then((closer) => {
      if (latest === opening) close = closer;
      else closer();
    })
    .catch(ended);
}

function disconnect(): void {
  latest = null;
  connected = false;
  close?.();
  close = null;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = null;
}

let started = false;

/** Runs for as long as the app is open. Safe to call again. */
export function startKitchenSync(): void {
  if (started) return;
  started = true;
  onKitchenWork(() => void syncKitchen());
  void syncKitchen();
  setInterval(() => {
    if (active) void syncKitchen();
  }, TICK_MS);
  let online: boolean | null = null;
  NetInfo.addEventListener((state) => {
    const now = state.isConnected === true && state.isInternetReachable !== false;
    if (now && online === false) void syncKitchen();
    online = now;
  });
  AppState.addEventListener("change", (next) => {
    active = next === "active";
    if (active) void syncKitchen();
    else disconnect();
  });
}
