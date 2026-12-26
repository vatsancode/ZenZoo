import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { billLabel, blankToReuse, emptyBill, type PosBill } from "../features/billing/bill";
import { keepBillsSaved, loadSavedBills } from "../features/billing/savedBills";
import { getDb } from "../services/local-db/database";
import { saveSaleOffline } from "../services/local-db/outbox";
import { disk, useDatabaseFile } from "./stubs/expo-sqlite";

// Open bills live on the tablet until they are paid or voided. Loading them again here is what the
// app does after it was closed: nothing is carried over in memory.

useDatabaseFile(join(mkdtempSync(join(tmpdir(), "zenzoo-bills-")), "till.db"));
const STORE = "store-1";
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

function bill(number: number, name = "", quantity = 1): PosBill {
  const line = { itemId: "tea", variantId: "tea-1", name: "Tea", unitPrice: 2000, note: "" };
  return { ...emptyBill(number), name, lines: [{ ...line, id: randomUUID(), quantity }] };
}

function pay(paid: PosBill, build?: () => never) {
  const id = randomUUID();
  return saveSaleOffline({
    id,
    prefix: "T1",
    openBillId: paid.id,
    build:
      build ??
      ((receiptNumber) => ({
        id,
        storeId: STORE,
        receiptNumber,
        soldAt: new Date().toISOString(),
        total: 2000,
      })),
  });
}

const reopened = async (store = STORE) => (await loadSavedBills(store)).bills;

beforeEach(async () => {
  disk.full = false;
  await settle();
  await (await getDb()).execAsync("DELETE FROM open_bills");
});

test("every open bill comes back exactly as it was, in the same order", async () => {
  const table4 = { ...bill(1, "Table 4", 3), discountText: "10" };
  table4.lines[0]!.note = "no sugar";
  const bills = [table4, bill(2), emptyBill(3)];
  keepBillsSaved(STORE, assert.fail).save(bills, bills[1]!.id);
  const again = await loadSavedBills(STORE);

  assert.deepEqual(again.bills, bills);
  assert.equal(again.activeId, bills[1]!.id);
  assert.deepEqual(again.bills.map(billLabel), ["Table 4", "Bill 2", "Bill 3"]);
});

test("empty bills from earlier days don't come back as extra tabs", async () => {
  for (let day = 0; day < 5; day += 1) {
    assert.deepEqual(await reopened(), []);
    const blank = emptyBill(1);
    keepBillsSaved(STORE, assert.fail).save([blank], blank.id);
    await settle();
  }
  assert.deepEqual(await reopened(), []);
  const tea = bill(1);
  keepBillsSaved(STORE, assert.fail).save([tea], tea.id);
  assert.deepEqual(await reopened(), [tea]);
});

test("the last of many quick changes is the one kept", async () => {
  const keeper = keepBillsSaved(STORE, assert.fail);
  let table = bill(1, "Table 1");
  for (let quantity = 1; quantity <= 50; quantity += 1) {
    table = { ...table, lines: [{ ...table.lines[0]!, quantity }] };
    keeper.save([table], table.id);
  }
  await settle();
  assert.equal((await reopened())[0]?.lines[0]?.quantity, 50);
});

test("a paid bill never comes back, even if the app closes before the receipt is dismissed", async () => {
  const [one, two] = [bill(1), bill(2)];
  const keeper = keepBillsSaved(STORE, assert.fail);
  keeper.save([one, two], one.id);
  // Changed again while the first save is running, so its write waits until after the payment.
  keeper.save([{ ...one, name: "Table 9" }, two], one.id);
  await pay(one);
  await settle();
  assert.deepEqual(await reopened(), [two]);
});

test("a bill whose sale was not saved stays open", async () => {
  const one = bill(1);
  keepBillsSaved(STORE, assert.fail).save([one], one.id);
  await settle();
  const failed = pay(one, () => {
    throw new Error("not saved");
  });
  await assert.rejects(failed);
  assert.deepEqual(await reopened(), [one]);
});

test("a voided bill is gone; a named bill with nothing on it stays", async () => {
  const voided = bill(1);
  const named = { ...emptyBill(2), name: "Table 2" };
  const keeper = keepBillsSaved(STORE, assert.fail);
  keeper.save([voided, named], voided.id);
  await settle();
  keeper.save([named], named.id);
  assert.deepEqual(await reopened(), [named]);
});

test("with nothing on any bill the till starts fresh, as before", async () => {
  const blank = emptyBill(7);
  keepBillsSaved(STORE, assert.fail).save([blank], blank.id);
  assert.deepEqual(await reopened(), []);
});

test("New bill goes to a bill that is still empty instead of adding another", () => {
  const [busy, blank, named] = [bill(1), emptyBill(2), { ...emptyBill(3), name: "Table 4" }];
  assert.equal(blankToReuse([busy, blank], blank), blank, "already on it");
  assert.equal(blankToReuse([blank, busy], busy), blank, "open behind this one");
  assert.equal(blankToReuse([blank, emptyBill(4)], blank), blank, "stays on the one in front");
  assert.equal(blankToReuse([busy, named], busy), undefined, "a named bill is somebody's");
});

test("another store's bills are not shown, and not lost", async () => {
  const one = bill(1);
  keepBillsSaved(STORE, assert.fail).save([one], one.id);
  await settle();
  assert.deepEqual(await reopened("store-2"), []);
  assert.deepEqual(await reopened(), [one]);
});

test("a full tablet is reported once, and the bill is saved when there is room", async () => {
  let reports = 0;
  const keeper = keepBillsSaved(STORE, () => (reports += 1));
  const one = bill(1);
  disk.full = true;
  keeper.save([one], one.id);
  await new Promise((resolve) => setTimeout(resolve, 3200));
  assert.equal(reports, 1);
  disk.full = false;
  await new Promise((resolve) => setTimeout(resolve, 3200));
  assert.deepEqual(await reopened(), [one]);
});

test("a bill that can't be read doesn't stop the others", async () => {
  const one = bill(1);
  keepBillsSaved(STORE, assert.fail).save([one], one.id);
  await settle();
  await (
    await getDb()
  ).runAsync("INSERT INTO open_bills (id, store_id, payload) VALUES ('bad', ?, '{')", STORE);
  assert.deepEqual(await reopened(), [one]);
});
