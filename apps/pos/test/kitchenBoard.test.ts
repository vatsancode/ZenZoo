import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, mock, test } from "node:test";
import NetInfo from "@react-native-community/netinfo";
import { saveSession, type PairedTill } from "../services/api/deviceSession";
import {
  applyChange,
  hasNewOrder,
  minutesSince,
  ticketFor,
  waitLabel,
} from "../services/kitchen/boardRules";
import {
  boardState,
  changeOrder,
  hideCategories,
  startBoard,
  resetBoardForTests,
  syncBoard,
} from "../services/kitchen/kitchenBoard";
import { loadKitchen, resetKitchenForTests } from "../services/kitchen/kitchenStore";
import type { KitchenOrder } from "../services/local-db/kitchenOrders";
import { server } from "./server";
import { useDatabaseFile } from "./stubs/expo-sqlite";

useDatabaseFile(join(mkdtempSync(join(tmpdir(), "zenzoo-board-")), "till.db"));
mock.method(globalThis, "setInterval", () => 0);
let network: (state: { isConnected: boolean; isInternetReachable: boolean }) => void = () => {};
mock.method(NetInfo, "addEventListener", (listener: typeof network) => {
  network = listener;
  return () => {};
});
const settle = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

class QuietXhr {
  open() {}
  setRequestHeader() {}
  abort() {}
  send() {}
}
Object.assign(globalThis, { XMLHttpRequest: QuietXhr });

const tablet: PairedTill = {
  deviceId: "k-1",
  tillName: "Kitchen",
  storeId: "store-1",
  storeName: "Main",
  type: "kitchen",
};
const pair = (till: PairedTill) =>
  saveSession({
    till,
    accessToken: "a",
    refreshToken: "r",
    accessExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  });

function arrives(...dishes: [name: string, category: string | null][]): KitchenOrder {
  const order: KitchenOrder = {
    id: randomUUID(),
    billId: randomUUID(),
    billName: "Table 4",
    number: 1,
    status: "new",
    paid: false,
    sentAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    items: dishes.map(([name, category]) => ({
      id: randomUUID(),
      name,
      quantity: 1,
      note: "",
      category: category ? { id: category, name: category } : null,
      started: false,
      done: false,
      cancelled: false,
      served: false,
    })),
  };
  server.kitchen.set(order.id, { ...structuredClone(order), heldSeconds: 0 });
  return order;
}
const shown = () => boardState().orders[0]!;
const real = (order: KitchenOrder) => server.kitchen.get(order.id)!;
const tick = (order: KitchenOrder, index: number, done = true) =>
  changeOrder({ action: "tick", orderId: order.id, itemIds: [order.items[index]!.id], done });

async function reopen() {
  await settle();
  resetBoardForTests();
  await syncBoard();
}

// Closing the kitchen screen ends everything it had running; if not, this file never finishes.
after(() => startBoard()());

beforeEach(async () => {
  await settle();
  Object.assign(server, { online: true, failing: false, kitchenOn: true });
  server.kitchen.clear();
  await pair({ ...tablet, deviceId: randomUUID() });
  resetBoardForTests();
  await syncBoard();
});

test("start, tick, undo and ready show at once and reach the server", async () => {
  const order = arrives(["Soup", null], ["Rice", null]);
  await syncBoard();
  assert.equal(ticketFor(shown(), [])?.column, "new");
  changeOrder({ action: "start", orderId: order.id, itemIds: order.items.map((one) => one.id) });
  assert.equal(ticketFor(shown(), [])?.column, "preparing", "before the server has answered");
  tick(order, 0);
  tick(order, 0, false);
  tick(order, 1);
  await settle();
  assert.deepEqual(
    real(order).items.map((one) => Boolean(one.done)),
    [false, true],
  );
  changeOrder({ action: "ready", orderId: order.id, itemIds: [order.items[0]!.id] });
  assert.equal(ticketFor(shown(), [])?.column, "ready");
  await settle();
  assert.ok(real(order).items.every((one) => one.done));
});

test("ticks made offline survive a restart and arrive later", async () => {
  const order = arrives(["Soup", null], ["Rice", null]);
  await syncBoard();
  server.online = false;
  tick(order, 0);
  await reopen();
  assert.equal(boardState().stuck, true);
  assert.equal(shown().items[0]!.done, true, "still on screen, from the tablet");
  assert.ok(!real(order).items[0]!.done);
  server.online = true;
  await syncBoard();
  assert.equal(real(order).items[0]!.done, true);
  assert.equal(boardState().stuck, false);
});

test("a tap on an order that was served meanwhile is dropped, and later taps go on", async () => {
  const gone = arrives(["Soup", null]);
  const other = arrives(["Rice", null]);
  await syncBoard();
  real(gone).status = "served";
  tick(gone, 0);
  tick(other, 0);
  await settle();
  assert.deepEqual(
    boardState().orders.map((one) => one.id),
    [other.id],
  );
  assert.equal(real(other).items[0]!.done, true);
});

test("a filtered screen shows its own dishes and says how many are elsewhere", async () => {
  arrives(["Cake", "bakes"], ["Lime soda", "drinks"], ["Special", null]);
  await syncBoard();
  hideCategories(["drinks"]);
  await reopen();
  assert.deepEqual(boardState().hidden, ["drinks"], "kept after a restart");
  assert.deepEqual(
    boardState().categories.map((one) => one.name),
    ["Bakes", "Drinks"],
  );
  const ticket = ticketFor(shown(), boardState().hidden)!;
  assert.deepEqual(
    ticket.items.map((one) => one.name),
    ["Cake", "Special"],
  );
  assert.equal(ticket.elsewhere, 1);

  changeOrder({
    action: "ready",
    orderId: shown().id,
    itemIds: ticket.items.map((one) => one.id),
  });
  assert.equal(ticketFor(shown(), ["drinks"])?.column, "ready");
  assert.equal(ticketFor(shown(), ["bakes"])?.column, "preparing", "the uncategorised one is done");
  assert.equal(shown().status, "preparing", "the order as a whole isn't ready");
  await settle();
});

test("an order that is all another kitchen's isn't shown; cancelled dishes are marked", () => {
  const order = arrives(["Lime soda", "drinks"]);
  assert.equal(ticketFor(order, ["drinks"]), null);
  order.items[0]!.cancelled = true;
  assert.equal(ticketFor(order, [])?.cancelled, true);
});

test("losing the network is said at once, not at the next check", async () => {
  const stop = startBoard();
  network({ isConnected: true, isInternetReachable: true });
  await settle();
  assert.equal(boardState().stuck, false);
  server.online = false;
  network({ isConnected: false, isInternetReachable: false });
  await settle();
  assert.equal(boardState().stuck, true);
  server.online = true;
  network({ isConnected: true, isInternetReachable: true });
  await settle();
  assert.equal(boardState().stuck, false);
  stop();
  await settle();
});

test("another pairing doesn't see the last one's orders or filter", async () => {
  arrives(["Soup", null]);
  await syncBoard();
  hideCategories(["drinks"]);
  await settle();
  server.online = false;
  await pair({ ...tablet, deviceId: "k-other" });
  await reopen();
  assert.deepEqual(boardState().orders, []);
  assert.deepEqual(boardState().hidden, []);
});

test("a kitchen tablet never acts as a till, nor a till as a kitchen", async () => {
  resetKitchenForTests();
  assert.equal(await loadKitchen(), null);
  await pair({ ...tablet, type: undefined });
  resetBoardForTests();
  await syncBoard();
  assert.equal(boardState().loaded, false);
  assert.equal(await loadKitchen(), "store-1");
});

test("a dish that is out can't be unticked, and leaves with the rest of its kitchen's", () => {
  const order = arrives(["Cake", "bakes"], ["Lime soda", "drinks"]);
  const [cake, soda] = order.items;
  Object.assign(cake!, { started: true, done: true, served: true });
  assert.equal(ticketFor(order, ["bakes"])?.column, "new", "the drink is still to make");
  assert.equal(ticketFor(order, ["drinks"]), null, "nothing left for this kitchen");
  const untick = { action: "tick", orderId: order.id, itemIds: [cake!.id], done: false } as const;
  const [after] = applyChange([order], { ...untick, itemIds: [cake!.id] });
  assert.equal(after!.items[0]!.done, true);
  assert.equal(soda!.done, false);
});

test("only an unseen order with dishes to start here rings", () => {
  const cake = arrives(["Cake", "bakes"]);
  const soda = arrives(["Lime soda", "drinks"]);
  const none = new Set<string>();
  assert.equal(hasNewOrder([cake], [], none), true);
  assert.equal(hasNewOrder([cake], [], new Set([cake.id])), false);
  assert.equal(hasNewOrder([soda], ["drinks"], none), false, "another kitchen's");
  assert.equal(hasNewOrder([soda, cake], ["drinks"], new Set([soda.id])), true);
  cake.items[0]!.cancelled = true;
  assert.equal(hasNewOrder([cake], [], none), false, "cancelled before it was seen");
});

test("what was already there when the app opened isn't new", async () => {
  arrives(["Soup", null]);
  await syncBoard();
  await settle();
  server.online = false;
  await reopen();
  assert.equal(boardState().orders.length, 1, "from the tablet");
  assert.equal(boardState().answered, false);
  server.online = true;
  await syncBoard();
  assert.equal(boardState().answered, true);
});

test("waiting times", () => {
  const now = Date.now();
  assert.equal(minutesSince(new Date(now + 5000).toISOString(), now), 0);
  assert.deepEqual([0, 1, 59, 60, 75].map(waitLabel), [
    "Now",
    "1 min",
    "59 min",
    "1 h",
    "1 h 15 min",
  ]);
});
