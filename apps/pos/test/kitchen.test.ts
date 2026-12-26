import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, mock, test } from "node:test";
import {
  billLabelFrom,
  billsToServe,
  progressOf,
  sentLineIds,
  withoutCancelled,
} from "../features/kitchen/kitchenView";
import { saveSession } from "../services/api/deviceSession";
import {
  cancelKitchenItem,
  kitchenState,
  loadKitchen,
  markItemServed,
  markServed,
  onKitchenProblem,
  renameKitchenBill,
  resetKitchenForTests,
  sendToKitchen,
  voidKitchenBill,
} from "../services/kitchen/kitchenStore";
import { startKitchenSync, syncKitchen } from "../services/kitchen/kitchenSync";
import { getDb } from "../services/local-db/database";
import { saveSaleOffline } from "../services/local-db/outbox";
import { server } from "./server";
import { disk, useDatabaseFile } from "./stubs/expo-sqlite";

useDatabaseFile(join(mkdtempSync(join(tmpdir(), "zenzoo-kitchen-")), "till.db"));
mock.method(globalThis, "setInterval", () => 0);
// Trying again later is left out, so that each test says when the till looks at the server.
const realSetTimeout = globalThis.setTimeout;
const settle = (ms = 80) => new Promise((resolve) => realSetTimeout(resolve, ms));

/** The push connection: opens, and stays quiet until a test says something changed. */
let said: (() => void) | null = null;
class PretendXhr {
  status = 200;
  responseText = "";
  onprogress: () => void = () => {};
  onloadend: () => void = () => {};
  open() {}
  setRequestHeader() {}
  abort() {}
  send() {
    said = () => {
      this.responseText += "event: changed\ndata: {}\n\n";
      this.onprogress();
    };
  }
}
Object.assign(globalThis, { XMLHttpRequest: PretendXhr });

const problems: string[] = [];
onKitchenProblem((message) => problems.push(message));

const item = (name: string) => ({ id: randomUUID(), name, quantity: 1, note: "", category: null });
const table = (name = "Table 4") => ({ id: randomUUID(), name });
const orders = () => kitchenState().orders;
const onServer = () => [...server.kitchen.values()];

/** What opening the app again does: nothing in memory, everything from the tablet. */
async function reopen() {
  await settle();
  resetKitchenForTests();
  await loadKitchen();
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
      return { id, storeId: "store-1", receiptNumber, soldAt, total: 100 };
    },
  });
  await syncKitchen();
  await settle();
}

beforeEach(async () => {
  await settle();
  Object.assign(server, { online: true, hanging: false, failing: false, kitchenOn: true });
  server.loseNextAnswer = false;
  server.kitchen.clear();
  disk.full = false;
  await saveSession({
    till: { deviceId: "till-1", tillName: "Counter 1", storeId: "store-1", storeName: "Main" },
    accessToken: "a",
    refreshToken: "r",
    accessExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  });
  await (await getDb()).execAsync("DELETE FROM kitchen_orders; DELETE FROM kitchen_queue");
  resetKitchenForTests();
  startKitchenSync();
  await syncKitchen();
  await settle();
  problems.length = 0;
});

test("an order goes to the kitchen, and the till hears what the kitchen did", async () => {
  const bill = table();
  const [soup, rice] = [item("Soup"), item("Rice")];
  const sending = sendToKitchen(bill, [soup, rice]);
  assert.deepEqual([...sentLineIds(orders(), bill.id)], [soup.id, rice.id], "locked from the tap");
  await sending;
  await settle();
  assert.equal(onServer().length, 1);
  assert.equal(billLabelFrom(orders(), false)?.text, "Sent");

  onServer()[0]!.status = "preparing";
  Object.assign(onServer()[0]!.items[0]!, { started: true, done: true });
  said!();
  await settle();
  assert.equal(billLabelFrom(orders(), false)?.text, "1 of 2 ready");
});

test("an order made offline waits on the tablet and arrives once, even after a restart", async () => {
  server.online = false;
  await sendToKitchen(table(), [item("Soup")]);
  await reopen();
  await syncKitchen();
  assert.equal(orders()[0]?.waiting, true);
  assert.equal(billLabelFrom(orders(), kitchenState().stuck)?.text, "Waiting for internet");

  server.online = true;
  server.loseNextAnswer = true; // The kitchen has it, but the till doesn't know.
  await syncKitchen();
  await syncKitchen();
  await settle();
  assert.equal(onServer().length, 1);
  assert.equal(orders()[0]?.waiting, false);
});

test("changes arrive in the order they were made", async () => {
  server.online = false;
  const bill = table("Bill 3");
  const [soup, rice] = [item("Soup"), item("Rice")];
  await sendToKitchen(bill, [soup, rice]);
  await sendToKitchen(bill, [item("Tea")]);
  await renameKitchenBill(bill.id, "Table 9");
  await cancelKitchenItem(orders()[0]!.id, soup.id);
  await markServed(orders()[0]!.id);
  server.online = true;
  await syncKitchen();
  await settle();
  assert.deepEqual(
    onServer().map((order) => [order.billName, order.number, order.status]),
    [
      ["Table 9", 1, "served"],
      ["Table 9", 2, "new"],
    ],
  );
  assert.deepEqual(
    onServer()[0]!.items.map((one) => one.cancelled),
    [true, false],
  );
  assert.deepEqual(withoutCancelled([{ ...bill, lines: [soup, rice] }], orders())[0]!.lines, [
    rice,
  ]);
  // Served, but its bill is still open: its line stays a sent one.
  assert.ok(sentLineIds(orders(), bill.id).has(rice.id));
  assert.ok(!sentLineIds(orders(), bill.id).has(soup.id));
});

test("what the server says never undoes a change it hasn't heard", async () => {
  await sendToKitchen(table(), [item("Soup")]);
  await settle();
  server.failing = true;
  await markServed(orders()[0]!.id);
  await settle();
  assert.equal(orders()[0]?.status, "served");
  server.failing = false;
  await syncKitchen();
  await settle();
  assert.equal(orders()[0]?.status, "served");
  assert.equal(onServer()[0]?.status, "served");
});

test("a paid bill stays until its food is served, also after a restart", async () => {
  const bill = table("Takeaway 2");
  await sendToKitchen(bill, [item("Soup")]);
  await sendToKitchen(bill, [item("Tea")]);
  await settle();
  await markServed(orders()[0]!.id);
  assert.deepEqual(billsToServe(orders(), [bill.id]), [], "not while the bill itself is open");

  await assert.rejects(pay(bill.id, true));
  assert.equal(
    orders().some((order) => order.paid),
    false,
    "a sale that failed pays nothing",
  );
  await pay(bill.id);
  await reopen();
  const [left] = billsToServe(orders(), []);
  assert.deepEqual([left?.name, left?.paid, left?.orders.length], ["Takeaway 2", true, 1]);
  assert.equal(onServer().find((order) => order.number === 2)?.paid, true);

  await markServed(left!.orders[0]!.id);
  assert.deepEqual(orders(), []);
});

test("dishes are served one by one, and the last one closes the order", async () => {
  const bill = table();
  const [soup, rice, tea] = [item("Soup"), item("Rice"), item("Tea")];
  await sendToKitchen(bill, [soup, rice, tea]);
  await settle();
  const id = orders()[0]!.id;
  Object.assign(onServer()[0]!.items[0]!, { started: true, done: true });
  Object.assign(onServer()[0]!.items[1]!, { started: true, done: true });
  onServer()[0]!.status = "preparing";
  await syncKitchen();
  await settle();

  server.online = false;
  await Promise.all([markItemServed(id, soup.id), markItemServed(id, soup.id)]);
  assert.equal(orders()[0]!.status, "preparing");
  assert.equal(progressOf(orders()), "1 ready · 1 of 3 served");
  await reopen();
  assert.equal(orders()[0]!.items[0]!.served, true, "kept on the tablet");
  await cancelKitchenItem(id, soup.id);
  assert.equal(orders()[0]!.items[0]!.cancelled, false, "food that is out can't be cancelled");

  server.online = true;
  server.calls.length = 0;
  await syncKitchen();
  await settle();
  const told = server.calls.filter((path) => path.endsWith("/items/served"));
  assert.equal(told.length, 1, "a double tap is told once");
  assert.deepEqual(
    onServer()[0]!.items.map((one) => one.served),
    [true, false, false],
  );

  await pay(bill.id);
  await markItemServed(id, rice.id);
  await cancelKitchenItem(id, tea.id);
  await settle();
  assert.equal(onServer()[0]!.status, "served", "the only one left was cancelled");
  assert.deepEqual(orders(), [], "paid and served: nothing left to do");
});

test("voiding a bill cancels only what is not out yet", async () => {
  const bill = table();
  const [soup, rice] = [item("Soup"), item("Rice")];
  await sendToKitchen(bill, [soup, rice]);
  await markItemServed(orders()[0]!.id, soup.id);
  await voidKitchenBill(bill.id);
  await settle();
  assert.deepEqual(
    onServer()[0]!.items.map((one) => [one.served, one.cancelled]),
    [
      [true, false],
      [false, true],
    ],
  );
  assert.deepEqual([orders(), problems], [[], []]);
});

test("a paid order the server has cleared goes from the till too", async () => {
  const bill = table();
  await sendToKitchen(bill, [item("Soup")]);
  await pay(bill.id);
  assert.equal(orders().length, 1);
  onServer()[0]!.status = "served";
  await syncKitchen();
  await settle();
  assert.deepEqual(orders(), []);
});

test("a voided bill is cancelled in the kitchen; one never sent never gets there", async () => {
  const bill = table();
  await sendToKitchen(bill, [item("Soup"), item("Rice")]);
  await settle();
  await voidKitchenBill(bill.id);
  await settle();
  assert.equal(onServer()[0]?.status, "cancelled");
  assert.deepEqual(orders(), []);

  server.kitchen.clear();
  server.online = false;
  const offline = table();
  await sendToKitchen(offline, [item("Tea")]);
  await voidKitchenBill(offline.id);
  server.online = true;
  await syncKitchen();
  await settle();
  assert.deepEqual(onServer(), []);
  assert.deepEqual(problems, []);
});

test("an order the server refuses is said, and its lines can be sent again", async () => {
  server.kitchenOn = false;
  const bill = table();
  await sendToKitchen(bill, [item("Soup")]);
  await settle();
  assert.deepEqual(orders(), []);
  assert.deepEqual(problems, ["Table 4, order 1 was not sent. Kitchen orders are switched off."]);
  assert.equal(kitchenState().enabled, false);
});

test("a full tablet says so and leaves the lines unsent", async () => {
  disk.full = true;
  const bill = table();
  await sendToKitchen(bill, [item("Soup")]);
  assert.equal(sentLineIds(orders(), bill.id).size, 0);
  assert.equal(problems.length, 1);
  disk.full = false;
  await syncKitchen();
  assert.deepEqual(onServer(), []);
});

test("a store without a kitchen screen sees nothing of it", async () => {
  server.kitchenOn = false;
  await syncKitchen();
  await reopen();
  assert.deepEqual(kitchenState(), { enabled: false, orders: [], stuck: false });
  await pay(randomUUID());
  assert.deepEqual(onServer(), []);
});
