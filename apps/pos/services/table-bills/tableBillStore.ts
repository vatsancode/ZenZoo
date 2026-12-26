import { ApiError, NetworkError, apiGet, apiPost } from "../api/client";
import { isTable, type PairedTill } from "../api/deviceSession";
import type { KitchenOrder, TableBillLine } from "../local-db/kitchenOrders";
import {
  applySentBillNews,
  dropLostBills,
  forgetSentBills,
  readSentBills,
  readTillTableBills,
  type SentBill,
  type SentBillNews,
  type SentStatus,
} from "../local-db/tableBills";

/**
 * Bills between the table tablets and the counter till as the screens see them
 * (docs/table-orders.md). tableBillActions.ts is what the person does; kitchenSync.ts keeps this in
 * step with the server.
 */

/** A bill as the server describes it. */
export interface TableBill {
  id: string;
  version: number;
  name: string;
  status: SentStatus | "paid" | "voided";
  lines: TableBillLine[];
  sentAt: string;
  table: { id: string; name: string };
  counter: { id: string; name: string } | null;
}

export interface TableBillsAnswer {
  inUse: boolean;
  bills: TableBill[];
  names?: NameInUse[];
}

export interface NameInUse {
  name: string;
  tablet: string;
}

export interface TableBillsState {
  /** This is a table tablet. */
  table: boolean;
  /** The store has table tablets, so a till shows "To pay". */
  inUse: boolean;
  /** Table tablet: its bills that are at the counter, or on their way. */
  sent: SentBill[];
  /** Till: bills it could open, and those another till has open. */
  toPay: TableBill[];
  /** Table tablet: names other tablets use now. */
  names: NameInUse[];
}

const NOTHING: TableBillsState = { table: false, inUse: false, sent: [], toPay: [], names: [] };
let state = NOTHING;
/** What the server last listed for a till, before leaving out what is already dealt with here. */
let listed: TableBill[] | null = null;
let tablet: PairedTill | null = null;

type Listener = () => void;
const listeners = new Set<Listener>();
export function subscribeTableBills(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
/** The same object until something changes. */
export const tableBillsState = (): TableBillsState => state;

function publish(next: Partial<TableBillsState>): void {
  const merged = { ...state, ...next };
  if (JSON.stringify(merged) === JSON.stringify(state)) return;
  state = merged;
  listeners.forEach((listener) => listener());
}

// --- what billing must act on -----------------------------------------------------------------------

export type TableBillEvent =
  /** Bills other than those already listed are ready to be paid. */
  | { kind: "arrived"; names: string[] }
  /** The server wouldn't take this bill; it is open on this tablet again. */
  | { kind: "refused"; payload: string; message: string }
  /** Another till has these now: they must go from the screen. */
  | { kind: "lost"; ids: string[] }
  | { kind: "finished"; name: string; outcome: "paid" | "voided" };

const eventListeners = new Set<(event: TableBillEvent) => void>();
export function onTableBillEvent(listener: (event: TableBillEvent) => void): () => void {
  eventListeners.add(listener);
  return () => {
    eventListeners.delete(listener);
  };
}
export function tellBilling(event: TableBillEvent): void {
  eventListeners.forEach((listener) => listener(event));
}

// --- keeping up -------------------------------------------------------------------------------------

/** The paired tablet, or null. Another store or kind of tablet starts from nothing. */
export async function loadTableBills(paired: PairedTill | null): Promise<void> {
  const same = tablet?.deviceId === paired?.deviceId && tablet?.storeId === paired?.storeId;
  tablet = paired;
  if (!same) {
    listed = null;
    state = NOTHING;
  }
  await reloadTableBills();
}

/** Brings the screens in line with this tablet's database. */
export async function reloadTableBills(): Promise<void> {
  if (!tablet) return publish(NOTHING);
  const { storeId, deviceId } = tablet;
  if (isTable(tablet)) {
    publish({ table: true, inUse: true, sent: await readSentBills(storeId), toPay: [] });
    return;
  }
  const here = await readTillTableBills(storeId);
  const dealtWith = new Set([...here.open, ...here.finishing]);
  // One this till has open, but which isn't on it, was opened when the app closed: open it again.
  const toPay = (listed ?? [])
    .filter((bill) => !dealtWith.has(bill.id))
    .map((bill) => (bill.counter?.id === deviceId ? { ...bill, counter: null } : bill));
  publish({ table: false, sent: [], toPay, names: [] });
}

/** Takes over what the server says. Called after everything queued here was sent. */
export async function applyTableBills(answer: TableBillsAnswer): Promise<void> {
  if (!tablet) return;
  if (isTable(tablet)) {
    await applyToTable(tablet.storeId, answer);
    publish({ names: answer.names ?? [] });
  } else {
    await applyToTill(tablet, answer);
  }
}

async function applyToTable(storeId: string, answer: TableBillsAnswer): Promise<void> {
  const news: SentBillNews[] = [];
  const finished: TableBillEvent[] = [];
  for (const bill of await readSentBills(storeId)) {
    if (bill.pending) continue;
    const now = answer.bills.find((one) => one.id === bill.id) ?? (await askAbout(bill.id));
    if (!now || now.status === "paid" || now.status === "voided") {
      news.push({ id: bill.id, status: "gone" });
      if (now) finished.push({ kind: "finished", name: now.name, outcome: now.status as "paid" });
    } else {
      news.push({ id: bill.id, status: now.status, counterName: now.counter?.name ?? null });
    }
  }
  if (news.length > 0) await applySentBillNews(news);
  finished.forEach(tellBilling);
}

/** A bill that left the list. Null when it isn't this tablet's (any more). */
async function askAbout(billId: string): Promise<TableBill | null> {
  try {
    return await apiGet<TableBill>(`/pos/table-bills/${billId}`);
  } catch (error) {
    if (error instanceof ApiError && error.code === "NOT_FOUND") return null;
    throw error;
  }
}

async function applyToTill(till: PairedTill, answer: TableBillsAnswer): Promise<void> {
  await forgetSentBills(till.storeId);
  const mine = new Set(
    answer.bills.filter((bill) => bill.counter?.id === till.deviceId).map((bill) => bill.id),
  );
  const { open } = await readTillTableBills(till.storeId);
  const lost = open.filter((id) => !mine.has(id));
  const dropped = lost.length > 0 ? await dropLostBills(lost) : [];
  if (dropped.length > 0) tellBilling({ kind: "lost", ids: dropped });

  const known = listed && new Set(listed.map((bill) => bill.id));
  const arrived = answer.bills.filter((bill) => !bill.counter && known && !known.has(bill.id));
  listed = answer.bills;
  publish({ inUse: answer.inUse });
  await reloadTableBills();
  if (arrived.length > 0) {
    tellBilling({ kind: "arrived", names: arrived.map((bill) => bill.name) });
  }
}

// --- asking the server ------------------------------------------------------------------------------

export type OpenedBill = TableBill & { orders: KitchenOrder[] };
export const askToOpen = (billId: string) =>
  apiPost<OpenedBill>(`/pos/table-bills/${billId}/open`, {});
export const askToTakeBack = (billId: string, version: number) =>
  apiPost<TableBill>(`/pos/table-bills/${billId}/take-back`, { version });

/** What to tell the person when asking failed. */
export function whyNot(error: unknown, offline: string): string {
  if (error instanceof NetworkError) return offline;
  if (error instanceof ApiError) return error.message;
  console.error("[table-bills] failed:", error);
  return "That didn't work. Try again.";
}

/** For tests: forgets everything in memory, as closing the app would. */
export function resetTableBillsForTests(): void {
  tablet = null;
  listed = null;
  state = NOTHING;
}
