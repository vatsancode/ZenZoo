// One tablet of qa/flows/m16: the app's own code, in a program of its own, doing what a waiter or
// a cashier might do at random, on a bad connection. m16 starts it, kills it, and starts it again.
import { randomUUID } from "node:crypto";
import { emptyBill, type PosBill } from "../../features/billing/bill";
import { loadSavedBills } from "../../features/billing/savedBills";
import {
  atCounter,
  backAtTable,
  savedBill,
  toCounter,
  toTable,
} from "../../features/table-bills/tableBill";
import { saveSession } from "../../services/api/deviceSession";
import { kitchenState, loadKitchen, sendToKitchen } from "../../services/kitchen/kitchenStore";
import { syncKitchen } from "../../services/kitchen/kitchenSync";
import { writeOpenBills } from "../../services/local-db/openBills";
import { saveSaleOffline } from "../../services/local-db/outbox";
import {
  giveBillBack,
  openTableBill,
  sendBillToCounter,
  takeBackBill,
} from "../../services/table-bills/tableBillActions";
import { onTableBillEvent, tableBillsState } from "../../services/table-bills/tableBillStore";
import { useDatabaseFile } from "../stubs/expo-sqlite";

const { file, token, till } = JSON.parse(process.argv[2]!);
useDatabaseFile(file);
Object.assign(globalThis, {
  XMLHttpRequest: class {
    open() {}
    setRequestHeader() {}
    abort() {}
    send() {}
  },
});

let online = true;
let calm = false;
const chance = (share: number) => Math.random() < share;
const pick = <T>(list: T[]): T | undefined => list[Math.floor(Math.random() * list.length)];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const realFetch = globalThis.fetch;
globalThis.fetch = (async (...request: Parameters<typeof fetch>) => {
  if (!calm && !online) throw new TypeError("Network request failed");
  const answer = await realFetch(...request);
  if (!calm && chance(0.08)) throw new TypeError("Network request failed");
  return answer;
}) as typeof fetch;

const tell = (what: string, detail: object = {}) => process.send!({ what, ...detail });
onTableBillEvent((event) => {
  if (event.kind === "refused" || event.kind === "lost") tell("problem", { event });
});

const bills = async () => (await loadSavedBills(till.storeId)).bills.filter((b) => b.lines.length);
const keep = (bill: PosBill) =>
  writeOpenBills({
    storeId: till.storeId,
    changed: [{ id: bill.id, payload: JSON.stringify(bill) }],
    removedIds: [],
    activeId: bill.id,
  });
const dish = () => ({
  id: randomUUID(),
  itemId: randomUUID(),
  variantId: randomUUID(),
  name: "Dish",
  unitPrice: 5000,
  quantity: 1,
  note: "",
});

/** Told before and after: when it is killed in between, either is fine. */
async function addDish(bill: PosBill): Promise<void> {
  const line = dish();
  tell("adding", { billId: bill.id, lineId: line.id });
  await keep({ ...bill, lines: [...bill.lines, line] });
  tell("added", { billId: bill.id, lineId: line.id });
}
async function toKitchen(bill: PosBill): Promise<void> {
  const sent = new Set(
    kitchenState().orders.flatMap((order) => order.items.map((item) => item.id)),
  );
  const unsent = bill.lines.filter((line) => !sent.has(line.id));
  if (unsent.length === 0) return;
  await sendToKitchen(
    { id: bill.id, name: bill.name },
    unsent.map(({ id, name, quantity, note }) => ({ id, name, quantity, note, category: null })),
  );
}
async function pay(bill: PosBill): Promise<void> {
  const id = randomUUID();
  await saveSaleOffline({
    id,
    prefix: till.tillName,
    openBillId: bill.id,
    build: (receiptNumber) => ({
      id,
      storeId: till.storeId,
      receiptNumber,
      soldAt: new Date().toISOString(),
      total: 100,
      billId: bill.id,
      lineIds: bill.lines.map((line) => line.id),
    }),
  });
}

async function waiter(finishing: boolean): Promise<void> {
  const open = await bills();
  const bill = pick(open);
  const back = tableBillsState().sent.find((one) => ["returned", "taken"].includes(one.status));
  if (back && (finishing || chance(0.5))) {
    await takeBackBill(back, backAtTable);
  } else if (bill && (finishing || chance(0.35))) {
    const { send, payload } = toCounter(bill);
    await sendBillToCounter(send, payload);
  } else if (finishing) {
    return;
  } else if (bill && chance(0.5)) {
    await (chance(0.5) ? toKitchen(bill) : addDish(bill));
  } else if (chance(0.4)) {
    const sent = pick(tableBillsState().sent);
    if (sent) await takeBackBill(sent, backAtTable);
  } else if (open.length < 4) {
    await addDish({ ...emptyBill(1), id: randomUUID(), name: `Table ${Date.now() % 1000}` });
  }
}

async function cashier(finishing: boolean): Promise<void> {
  const bill = pick(await bills());
  const free = pick(tableBillsState().toPay.filter((one) => !one.counter));
  if (bill && (finishing || chance(0.4))) await pay(bill);
  else if (bill && chance(0.3)) {
    const [first, ...rest] = bill.lines;
    const cancel = rest.length > 0 && chance(0.5);
    if (cancel) tell("removing", { billId: bill.id, lineId: first!.id });
    await giveBillBack(toTable(cancel ? { ...bill, lines: rest } : bill));
  } else if (bill && chance(0.6)) {
    await (chance(0.5) ? toKitchen(bill) : addDish(bill));
  } else if (free) {
    const opened = await openTableBill(free.id, atCounter);
    if (opened.ok && savedBill(opened.payload).id !== free.id) tell("problem", { event: "id" });
  }
}

process.on("message", (message) => {
  if (message === "calm") calm = true;
});
async function main(): Promise<void> {
  const soon = new Date(Date.now() + 3_000_000).toISOString();
  await saveSession({ till, accessToken: token, refreshToken: "none", accessExpiresAt: soon });
  await loadKitchen();
  let quiet = 0;
  while (quiet < 30) {
    if (chance(0.1)) online = !online;
    await (till.type === "table" ? waiter(calm) : cashier(calm));
    void syncKitchen();
    await wait(calm ? 80 : 40 * Math.random());
    const { sent, toPay } = tableBillsState();
    const open = (await bills()).length;
    const busy = open + sent.length + toPay.length;
    if (calm) tell("left", { open, sent: sent.map((one) => one.status), toPay: toPay.length });
    quiet = calm && busy === 0 ? quiet + 1 : 0;
  }
  await syncKitchen();
  await wait(300);
  tell("finished");
  await wait(50);
  process.exit(0);
}
void main();
