import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, mock, test } from "node:test";
import { emptyBill } from "../features/billing/bill";
import { keepBillsSaved } from "../features/billing/savedBills";
import { disconnect } from "../features/pairing/disconnectService";
import { onPairingEnded, takePairingEndedNotice } from "../services/api/client";
import { getPairedTill, saveSession } from "../services/api/deviceSession";
import { changeOrder, resetBoardForTests, syncBoard } from "../services/kitchen/kitchenBoard";
import { resetKitchenForTests, sendToKitchen } from "../services/kitchen/kitchenStore";
import { syncKitchen } from "../services/kitchen/kitchenSync";
import { getDb } from "../services/local-db/database";
import { queueSummary, saveSaleOffline } from "../services/local-db/outbox";
import { resetUploaderForTests } from "../services/sync/salesUpload";
import { server } from "./server";
import { useDatabaseFile } from "./stubs/expo-sqlite";

useDatabaseFile(join(mkdtempSync(join(tmpdir(), "zenzoo-disconnect-")), "till.db"));
mock.method(globalThis, "setInterval", () => 0);
Object.assign(globalThis, {
  XMLHttpRequest: class {
    open() {}
    setRequestHeader() {}
    abort() {}
    send() {}
  },
});
let ended = 0;
onPairingEnded(() => (ended += 1));

const pair = (type: "till" | "kitchen") =>
  saveSession({
    till: { deviceId: `${type}-1`, tillName: "One", storeId: "store-1", storeName: "Main", type },
    accessToken: "a",
    refreshToken: "r",
    accessExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  });
const reason = async () => {
  const result = await disconnect();
  return result.ok ? null : result.error;
};
const told = () => server.calls.filter((path) => path === "/pos/disconnect").length;

beforeEach(async () => {
  Object.assign(server, { online: true, tillRefused: false, calls: [], kitchenOn: true });
  server.sales.clear();
  server.kitchen.clear();
  ended = 0;
  resetUploaderForTests();
  resetKitchenForTests();
  resetBoardForTests();
  await (
    await getDb()
  ).execAsync(
    "DELETE FROM outbox; DELETE FROM local_sales; DELETE FROM open_bills; DELETE FROM kitchen_orders; DELETE FROM kitchen_queue;",
  );
  await pair("till");
});

test("a till with nothing left to do is let go, and the app goes to pairing", async () => {
  assert.equal(await reason(), null);
  assert.equal(told(), 1);
  assert.equal(await getPairedTill(), null);
  assert.equal(ended, 1);
  assert.equal(takePairingEndedNotice(), null, "it was asked for, so nothing to explain");
});

test("a till with an open bill stays", async () => {
  const table = { ...emptyBill(1), name: "Table 4" };
  keepBillsSaved("store-1", assert.fail).save([table], table.id);
  assert.match((await reason())!, /1 open bill first/);
  assert.equal(told(), 0);
  assert.ok(await getPairedTill());
});

test("a sale is sent first, and without internet the till stays", async () => {
  const id = randomUUID();
  await saveSaleOffline({
    id,
    prefix: "T1",
    build: (receiptNumber) => ({
      id,
      storeId: "store-1",
      receiptNumber,
      soldAt: new Date().toISOString(),
      total: 5000,
    }),
  });
  server.online = false;
  assert.match((await reason())!, /1 sale hasn't reached the server/);
  assert.ok(await getPairedTill());
  server.online = true;
  assert.equal(await reason(), null);
  assert.equal(server.sales.size, 1);
  assert.equal((await queueSummary()).waiting, 0);
});

test("food still to be served keeps the till", async () => {
  await syncKitchen();
  const item = { id: randomUUID(), name: "Soup", quantity: 1, note: "", category: null };
  await sendToKitchen({ id: randomUUID(), name: "Table 4" }, [item]);
  assert.match((await reason())!, /served first/);
  assert.ok(await getPairedTill());
});

test("a kitchen screen sends its last ticks before it is let go", async () => {
  await pair("kitchen");
  const item = { id: "soup", name: "Soup", quantity: 1, note: "", category: null };
  const order = { id: "o1", billId: "b1", billName: "Table 4", number: 1, heldSeconds: 0 };
  server.kitchen.set("o1", {
    ...order,
    paid: false,
    status: "new",
    items: [{ ...item, started: false, done: false, cancelled: false }],
  });
  await syncBoard();
  server.online = false;
  changeOrder({ action: "ready", orderId: "o1", itemIds: ["soup"] });
  assert.match((await reason())!, /haven't reached the server/);
  assert.ok(await getPairedTill());
  server.online = true;
  assert.equal(await reason(), null);
  assert.equal(server.kitchen.get("o1")!.items[0]!.done, true);
  assert.equal(await getPairedTill(), null);
});

test("no internet: the tablet stays connected and says why", async () => {
  server.online = false;
  assert.ok(await reason());
  assert.ok(await getPairedTill());
  assert.equal(ended, 0);
});

test("already switched off in Admin counts as disconnected", async () => {
  server.tillRefused = true;
  assert.equal(await reason(), null);
  assert.equal(await getPairedTill(), null);
});
