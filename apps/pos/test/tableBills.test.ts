import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, mock, test } from "node:test";
import { emptyBill, type PosBill } from "../features/billing/bill";
import { loadSavedBills } from "../features/billing/savedBills";
import { disconnect } from "../features/pairing/disconnectService";
import {
  atCounter,
  backAtTable,
  nameTakenBy,
  savedBill,
  sentLabel,
  toCounter,
  toTable,
} from "../features/table-bills/tableBill";
import { clearSession, saveSession } from "../services/api/deviceSession";
import {
  kitchenState,
  resetKitchenForTests,
  sendToKitchen,
  voidTableBill,
} from "../services/kitchen/kitchenStore";
import { syncKitchen } from "../services/kitchen/kitchenSync";
import { getDb } from "../services/local-db/database";
import { writeOpenBills } from "../services/local-db/openBills";
import { saveSaleOffline } from "../services/local-db/outbox";
import {
  billChargedByHand,
  giveBillBack,
  openTableBill,
  sendBillToCounter,
  takeBackBill,
} from "../services/table-bills/tableBillActions";
import {
  onTableBillEvent,
  resetTableBillsForTests,
  tableBillsState,
  type TableBillEvent,
} from "../services/table-bills/tableBillStore";
import { server } from "./server";
import { disk, useDatabaseFile } from "./stubs/expo-sqlite";

useDatabaseFile(join(mkdtempSync(join(tmpdir(), "zenzoo-tables-")), "till.db"));
mock.method(globalThis, "setInterval", () => 0);
const settle = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
Object.assign(globalThis, {
  XMLHttpRequest: class {
    open() {}
    setRequestHeader() {}
    abort() {}
    send() {}
  },
});

server.tablesInUse = true;
// An unpaired tablet closes its connection; if not, this file never finishes.
after(async () => {
  await clearSession();
  await round();
});

let events: TableBillEvent[] = [];
onTableBillEvent((event) => events.push(event));

const STORE = "store-1";
async function become(type: "table" | "till") {
  server.asking = { id: `${type}-1`, name: type === "table" ? "Tables 1" : "Counter 1", type };
  const { id: deviceId, name: tillName } = server.asking;
  await saveSession({
    till: { deviceId, tillName, storeId: STORE, storeName: "Main", type },
    accessToken: "a",
    refreshToken: "r",
    accessExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  });
  restart();
  await round();
}
/** Closing the app: only the database is left. */
function restart() {
  resetKitchenForTests();
  resetTableBillsForTests();
}
async function round() {
  await syncKitchen();
  await settle();
}
const saved = async () => (await loadSavedBills(STORE)).bills;
const sent = () => tableBillsState().sent;
const real = (bill: { id: string }) => server.tableBills.get(bill.id)!;

async function openBill(name: string, dishes = ["Soup"]): Promise<PosBill> {
  const lines = dishes.map((dish) => ({
    id: randomUUID(),
    itemId: "i",
    variantId: "v",
    name: dish,
    unitPrice: 5000,
    quantity: 1,
    note: "",
  }));
  const bill = { ...emptyBill(1), id: randomUUID(), name, lines };
  await keep(bill);
  return bill;
}
const keep = (bill: PosBill) =>
  writeOpenBills({
    storeId: STORE,
    changed: [{ id: bill.id, payload: JSON.stringify(bill) }],
    removedIds: [],
    activeId: bill.id,
  });
async function sendOff(bill: PosBill) {
  const { send, payload } = toCounter(bill);
  const result = await sendBillToCounter(send, payload);
  await settle();
  return result;
}
/** A table's bill that is waiting at the counter, on a till. */
function arrives(name: string, dishes = ["Soup"]) {
  const id = randomUUID();
  const lines = dishes.map((dish) => ({
    id: randomUUID(),
    itemId: "i",
    variantId: "v",
    name: dish,
    unitPrice: 5000,
    quantity: 1,
    note: "",
  }));
  const table = { id: "table-1", name: "Tables 1" };
  const sentAt = new Date().toISOString();
  const bill = { id, version: 1, name, lines, status: "waiting", sentAt, table, counter: null };
  server.tableBills.set(id, bill);
  return bill;
}
async function claim(bill: { id: string }): Promise<PosBill> {
  const result = await openTableBill(bill.id, atCounter);
  assert.ok(result.ok);
  await settle();
  return savedBill(result.payload);
}
async function pay(billId: string, fail = false) {
  const id = randomUUID();
  await saveSaleOffline({
    id,
    prefix: "T1",
    openBillId: billId,
    build: (receiptNumber) => {
      if (fail) throw new Error("not saved");
      const soldAt = new Date().toISOString();
      return { id, storeId: STORE, receiptNumber, soldAt, total: 100 };
    },
  });
  await round();
}

beforeEach(async () => {
  await settle();
  Object.assign(server, { online: true, failing: false, loseNextAnswer: false, kitchenOn: true });
  server.kitchen.clear();
  server.tableBills.clear();
  server.billCalls = [];
  disk.full = false;
  const db = await getDb();
  await db.execAsync(
    "DELETE FROM open_bills; DELETE FROM sent_bills; DELETE FROM kitchen_orders; DELETE FROM kitchen_queue; DELETE FROM outbox; DELETE FROM local_sales;",
  );
  await become("table");
  events = [];
});

// --- on a table tablet ---

test("a sent bill leaves the open ones and waits at the counter", async () => {
  const bill = await openBill("Table 4");
  assert.ok((await sendOff(bill)).ok);
  assert.deepEqual(await saved(), []);
  assert.equal(real(bill).status, "waiting");
  assert.equal(sent()[0]!.pending, false);
  assert.equal(sentLabel(sent()[0]!, false).text, "At the counter");
});

test("the counter never gets a bill before its kitchen orders", async () => {
  server.online = false;
  const bill = await openBill("Table 4");
  await sendToKitchen({ id: bill.id, name: "Table 4" }, [
    { id: bill.lines[0]!.id, name: "Soup", quantity: 1, note: "", category: null },
  ]);
  await sendOff(bill);
  server.online = true;
  server.calls = [];
  await round();
  const kitchenFirst = server.calls.findIndex((path) => path === "/pos/kitchen/orders");
  const billAt = server.calls.findIndex((path) => path.startsWith("/pos/table-bills/"));
  assert.ok(kitchenFirst >= 0 && kitchenFirst < billAt);
  assert.equal(server.kitchen.size, 1);
});

test("sent offline, it survives a restart and goes out later, once", async () => {
  server.online = false;
  const bill = await openBill("Table 4");
  await sendOff(bill);
  restart();
  await round();
  assert.equal(sent()[0]!.pending, true);
  assert.equal(sentLabel(sent()[0]!, true).text, "Not sent yet");
  assert.deepEqual(await saved(), [], "not on both sides");
  server.online = true;
  server.loseNextAnswer = true;
  await round();
  await round();
  assert.equal(real(bill).status, "waiting");
  assert.equal(sent()[0]!.pending, false);
});

test("a full tablet: the bill stays where it was", async () => {
  const bill = await openBill("Table 4");
  disk.full = true;
  assert.equal((await sendOff(bill)).ok, false);
  disk.full = false;
  assert.equal((await saved()).length, 1);
  assert.equal(server.tableBills.size, 0);
});

test("taken back, changed and sent again, the counter gets the new one", async () => {
  const bill = await openBill("Table 4");
  await sendOff(bill);
  const back = await takeBackBill(sent()[0]!, backAtTable);
  assert.ok(back.ok);
  assert.equal(real(bill).status, "taken");
  assert.equal(sent().length, 0);
  assert.equal((await saved())[0]!.sentVersion, 1);
  const more = { ...savedBill(back.payload), name: "Table 5" };
  await sendOff(more);
  assert.deepEqual([real(bill).version, real(bill).name], [2, "Table 5"]);
});

test("one the counter has open can't be taken back", async () => {
  const bill = await openBill("Table 4");
  await sendOff(bill);
  real(bill).counter = { id: "till-2", name: "Counter 2" };
  real(bill).status = "open";
  const back = await takeBackBill(sent()[0]!, backAtTable);
  assert.ok(!back.ok && back.error.includes("Counter 2"));
  await round();
  assert.equal(sentLabel(sent()[0]!, false).text, "Being charged");
  assert.deepEqual(await saved(), []);
});

test("offline, nothing is taken back on a guess", async () => {
  const bill = await openBill("Table 4");
  await sendOff(bill);
  server.online = false;
  const back = await takeBackBill(sent()[0]!, backAtTable);
  assert.ok(!back.ok && back.error.includes("No internet"));
  assert.equal(sent().length, 1);
  assert.deepEqual(await saved(), []);
});

test("a lost answer to taking it back leaves it ready to open", async () => {
  const bill = await openBill("Table 4");
  await sendOff(bill);
  server.loseNextAnswer = true;
  assert.equal((await takeBackBill(sent()[0]!, backAtTable)).ok, false);
  await round();
  assert.equal(sent()[0]!.status, "taken");
  assert.ok((await takeBackBill(sent()[0]!, backAtTable)).ok);
  assert.equal((await saved()).length, 1);
});

test("sent back by the counter, it opens without the dish that was cancelled", async () => {
  const bill = await openBill("Table 4", ["Soup", "Rice"]);
  await sendOff(bill);
  Object.assign(real(bill), { status: "returned", lines: [bill.lines[1]] });
  await round();
  assert.equal(sentLabel(sent()[0]!, false).text, "Sent back");
  const back = await takeBackBill(sent()[0]!, backAtTable);
  assert.ok(back.ok);
  assert.deepEqual(
    savedBill(back.payload).lines.map((line) => line.name),
    ["Rice"],
  );
});

test("a paid bill goes, and the waiter is told", async () => {
  const bill = await openBill("Table 4");
  await sendOff(bill);
  real(bill).status = "paid";
  await round();
  assert.equal(sent().length, 0);
  assert.deepEqual(events, [{ kind: "finished", name: "Table 4", outcome: "paid" }]);
});

test("charged by hand: the bill is not offered to the counter later", async () => {
  server.online = false;
  const bill = await openBill("Table 4");
  await sendOff(bill);
  assert.ok((await billChargedByHand(sent()[0]!)).ok);
  assert.equal(sent().length, 0);
  server.online = true;
  await round();
  assert.deepEqual(server.billCalls, ["take-back"]);
  assert.equal(real(bill).status, "taken");
});

test("a bill the server refuses is open on the tablet again", async () => {
  const bill = await openBill("Table 4");
  const fetchNow = globalThis.fetch;
  globalThis.fetch = (async (input: string, init?: RequestInit) =>
    init?.method === "PUT"
      ? new Response(JSON.stringify({ error: "Too long.", code: "UNREADABLE" }), { status: 400 })
      : fetchNow(input, init)) as typeof fetch;
  await sendOff(bill);
  globalThis.fetch = fetchNow;
  assert.equal(events[0]?.kind, "refused");
  assert.equal(sent().length, 0);
  assert.equal((await saved())[0]!.id, bill.id);
});

test("it can't be disconnected with a bill unsent or sent back", async () => {
  const bill = await openBill("Table 4");
  await sendOff(bill);
  real(bill).status = "returned";
  await round();
  const result = await disconnect();
  assert.ok(!result.ok && result.error.includes("sent a bill back"));
});

test("names are compared as a person would", () => {
  const elsewhere = [{ name: "Table 4", tablet: "Tables 2" }];
  assert.equal(nameTakenBy(" table  4", "x", [], elsewhere), "Tables 2");
  assert.equal(nameTakenBy("Table 40", "x", [], elsewhere), null);
  assert.equal(nameTakenBy("Table 1", "x", [{ id: "x", label: "Table 1" }], []), null);
  assert.equal(nameTakenBy("Table 1", "x", [{ id: "y", label: "table 1" }], []), "this tablet");
  assert.equal(nameTakenBy("", "x", [{ id: "y", label: "" }], []), null);
});

// --- on the counter till ---

test("a bill that arrives is offered and announced; those there at the start are not", async () => {
  arrives("Table 1");
  await become("till");
  assert.equal(events.length, 0);
  arrives("Table 2");
  await round();
  assert.deepEqual(events, [{ kind: "arrived", names: ["Table 2"] }]);
  assert.equal(tableBillsState().toPay.length, 2);
});

test("opened with its kitchen orders, so nothing is cooked twice", async () => {
  await become("till");
  const bill = arrives("Table 4");
  const item = { id: bill.lines[0]!.id, name: "Soup", quantity: 1, note: "" };
  const order = { id: randomUUID(), billId: bill.id, billName: "Table 4", number: 1 };
  server.kitchen.set(order.id, {
    ...order,
    heldSeconds: 0,
    paid: false,
    status: "new",
    items: [{ ...item, done: false, started: false, cancelled: false, served: false }],
  });
  await round();
  const opened = await claim(bill);
  assert.equal(opened.table?.tablet, "Tables 1");
  assert.deepEqual(
    kitchenState().orders.map((one) => one.id),
    [order.id],
  );
  assert.equal(tableBillsState().toPay.length, 0);
  restart();
  await round();
  assert.equal((await saved())[0]!.id, bill.id, "still open after a restart");
});

test("another till has it: refused, and nothing is opened", async () => {
  await become("till");
  const bill = arrives("Table 4");
  await round();
  Object.assign(real(bill), { status: "open", counter: { id: "till-2", name: "Counter 2" } });
  const result = await openTableBill(bill.id, atCounter);
  assert.ok(!result.ok && result.error.includes("Counter 2"));
  assert.deepEqual(await saved(), []);
});

test("a lost answer to opening it: offered again, and opens", async () => {
  await become("till");
  const bill = arrives("Table 4");
  await round();
  server.loseNextAnswer = true;
  assert.equal((await openTableBill(bill.id, atCounter)).ok, false);
  await round();
  assert.equal(real(bill).status, "open");
  assert.equal(tableBillsState().toPay[0]!.counter, null);
  await claim(bill);
  assert.equal((await saved()).length, 1);
});

test("paid offline: never offered or opened again, and told later", async () => {
  await become("till");
  const bill = arrives("Table 4");
  await round();
  await claim(bill);
  server.online = false;
  await pay(bill.id);
  restart();
  await round();
  assert.deepEqual(await saved(), []);
  assert.equal(tableBillsState().toPay.length, 0);
  server.online = true;
  await round();
  assert.equal(real(bill).status, "paid");
});

test("a sale that wasn't saved doesn't tell anyone the bill is paid", async () => {
  await become("till");
  const bill = arrives("Table 4");
  await round();
  await claim(bill);
  await assert.rejects(pay(bill.id, true));
  await round();
  assert.equal(real(bill).status, "open");
  assert.equal((await saved()).length, 1);
});

test("voided, even with nothing in the kitchen", async () => {
  await become("till");
  const bill = arrives("Table 4");
  await round();
  await claim(bill);
  assert.equal(await voidTableBill(bill.id, "Left"), true);
  await round();
  assert.equal(real(bill).status, "voided");
  assert.deepEqual(await saved(), []);
});

test("given back offline: gone from the till at once, and the table gets it later", async () => {
  await become("till");
  const bill = arrives("Table 4", ["Soup", "Rice"]);
  await round();
  const opened = await claim(bill);
  server.online = false;
  const left = { ...opened, lines: opened.lines.slice(1) };
  assert.ok((await giveBillBack(toTable(left))).ok);
  await round();
  assert.deepEqual(await saved(), []);
  assert.equal(tableBillsState().toPay.length, 0);
  server.online = true;
  await round();
  assert.deepEqual([real(bill).status, real(bill).lines.length], ["returned", 1]);
});

test("a bill another till took over goes from this one; its own bills stay", async () => {
  await become("till");
  const bill = arrives("Table 4");
  await round();
  await claim(bill);
  const own = await openBill("Walk-in");
  Object.assign(real(bill), { counter: { id: "till-2", name: "Counter 2" } });
  await round();
  assert.deepEqual(events.at(-1), { kind: "lost", ids: [bill.id] });
  assert.deepEqual(
    (await saved()).map((one) => one.id),
    [own.id],
  );
});

test("the till's own bills never tell the server about a table", async () => {
  await become("till");
  const own = await openBill("Walk-in");
  await pay(own.id);
  assert.deepEqual(server.billCalls, []);
});
