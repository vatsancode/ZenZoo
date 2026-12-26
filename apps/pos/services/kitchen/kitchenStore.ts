import * as Crypto from "expo-crypto";
import { getPairedTill, isKitchen } from "../api/deviceSession";
import { readDeviceSetting, saveDeviceSetting } from "../local-db/deviceSettings";
import {
  readKitchenOrders,
  saveBillName,
  saveCancelledItem,
  saveKitchenOrder,
  saveServed,
  saveServedItem,
  saveVoidedBill,
  type KitchenItem,
  type KitchenOrder,
  type SavedKitchenOrder,
} from "../local-db/kitchenOrders";
import { loadTableBills } from "../table-bills/tableBillStore";

/**
 * This till's kitchen orders as the screens see them. Everything the cashier does is saved on the
 * tablet first and shows at once; kitchenSync.ts tells the server and brings back what the kitchen
 * did.
 */
export interface KitchenState {
  /** The store sends orders to a kitchen screen. */
  enabled: boolean;
  /** Oldest first; closed ones too, while their bill is open. */
  orders: SavedKitchenOrder[];
  /** The server can't be told right now; what waits is sent once it can. */
  stuck: boolean;
}

const SETTING = "kitchen_orders";
interface Setting {
  storeId: string;
  enabled: boolean;
}

let storeId: string | null = null;
let state: KitchenState = { enabled: false, orders: [], stuck: false };
// Orders on their way into the database. They count as sent from the tap, so the lines can't be
// changed (or sent again) in between.
let saving: SavedKitchenOrder[] = [];

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeKitchen(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The same object until something changes. */
export function kitchenState(): KitchenState {
  return state;
}

function publish(next: Partial<KitchenState>): void {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

// --- problems the cashier must hear about ---------------------------------------------------------

type ProblemListener = (message: string) => void;
const problemListeners = new Set<ProblemListener>();

export function onKitchenProblem(listener: ProblemListener): () => void {
  problemListeners.add(listener);
  return () => {
    problemListeners.delete(listener);
  };
}

export function reportKitchenProblem(message: string): void {
  problemListeners.forEach((listener) => listener(message));
}

// --- reading ----------------------------------------------------------------------------------------

let reads = 0;

/** Brings the screens in line with the tablet's database. */
export async function reloadKitchen(): Promise<void> {
  if (storeId === null) return;
  reads += 1;
  const read = reads;
  const { orders } = await readKitchenOrders(storeId);
  // A later read knows more.
  if (read !== reads) return;
  const missing = saving.filter((order) => !orders.some((saved) => saved.id === order.id));
  const next = [...orders, ...missing];
  if (JSON.stringify(next) !== JSON.stringify(state.orders)) publish({ orders: next });
}

/** The paired store's orders, from the tablet. Safe to call again: it reads them once per store. */
export async function loadKitchen(): Promise<string | null> {
  const tablet = await getPairedTill();
  // A kitchen screen has its own list of orders (kitchenBoard.ts).
  const paired = tablet && !isKitchen(tablet) ? tablet.storeId : null;
  await loadTableBills(paired === null ? null : tablet);
  if (paired === null || paired === storeId) return paired;
  const setting = await readDeviceSetting<Setting>(SETTING);
  const { orders } = await readKitchenOrders(paired);
  storeId = paired;
  reads += 1;
  publish({
    enabled: setting?.storeId === paired && setting.enabled,
    orders,
    stuck: false,
  });
  return paired;
}

export function setKitchenEnabled(enabled: boolean): void {
  if (storeId === null || enabled === state.enabled) return;
  publish({ enabled });
  // Kept so the till knows it with no connection too.
  saveDeviceSetting(SETTING, { storeId, enabled } satisfies Setting).catch((error) =>
    console.error("[kitchen] could not save the setting:", error),
  );
}

export function setKitchenStuck(stuck: boolean): void {
  if (stuck !== state.stuck) publish({ stuck });
}

// --- what the cashier does ----------------------------------------------------------------------------

let wake = () => {};
/** Set by kitchenSync.ts: called when there is something to tell the server. */
export function onKitchenWork(run: () => void): void {
  wake = run;
}

/** Saves one change, shows it and has it sent. False (and said so) when the tablet couldn't save it. */
async function change(write: (store: string) => Promise<void>): Promise<boolean> {
  if (storeId === null) return false;
  try {
    await write(storeId);
  } catch (error) {
    console.error("[kitchen] could not save a change:", error);
    reportKitchenProblem("That was not saved on this tablet. Try again.");
    return false;
  }
  await reloadKitchen().catch((error) => console.error("[kitchen] could not reload:", error));
  wake();
  return true;
}

export type NewKitchenItem = Pick<KitchenItem, "id" | "name" | "quantity" | "note" | "category">;

/** Sends these lines of a bill as its next order. */
export async function sendToKitchen(
  bill: { id: string; name: string },
  items: NewKitchenItem[],
): Promise<void> {
  if (items.length === 0) return;
  const earlier = state.orders.filter((order) => order.billId === bill.id);
  const order: KitchenOrder = {
    id: Crypto.randomUUID(),
    billId: bill.id,
    billName: bill.name,
    number: Math.max(0, ...earlier.map((one) => one.number)) + 1,
    status: "new",
    paid: false,
    sentAt: new Date().toISOString(),
    items: items.map((item) => ({
      ...item,
      started: false,
      done: false,
      cancelled: false,
      served: false,
    })),
  };
  const shown = { ...order, waiting: true };
  saving = [...saving, shown];
  publish({ orders: [...state.orders, shown] });
  const saved = await change((store) => saveKitchenOrder(store, order));
  saving = saving.filter((one) => one !== shown);
  if (!saved) publish({ orders: state.orders.filter((one) => one.id !== order.id) });
}

export function markServed(orderId: string): Promise<boolean> {
  return change((store) => saveServed(store, orderId));
}

export function markItemServed(orderId: string, itemId: string): Promise<boolean> {
  return change((store) => saveServedItem(store, orderId, itemId));
}

export function cancelKitchenItem(orderId: string, itemId: string): Promise<boolean> {
  return change((store) => saveCancelledItem(store, orderId, itemId));
}

export async function voidKitchenBill(billId: string): Promise<void> {
  if (!state.orders.some((order) => order.billId === billId)) return;
  await change((store) => saveVoidedBill(store, billId));
}

/** A table's bill, thrown away at the counter: its table is told too. False when it wasn't saved. */
export function voidTableBill(billId: string, reason: string): Promise<boolean> {
  return change((store) => saveVoidedBill(store, billId, reason));
}

export async function renameKitchenBill(billId: string, name: string): Promise<void> {
  await change((store) => saveBillName(store, billId, name));
}

/** After a sale: its bill's orders were marked paid together with it. */
export function kitchenBillPaid(): void {
  void change(async () => {});
}

/** For tests: forgets everything in memory, as closing the app would. */
export function resetKitchenForTests(): void {
  storeId = null;
  saving = [];
  state = { enabled: false, orders: [], stuck: false };
}
