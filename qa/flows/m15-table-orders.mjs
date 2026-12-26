// M15: table tablets that send their bills to the counter till (docs/table-orders.md): who owns a
// bill, what each kind of tablet may not do, and repeated, late or simultaneous messages.
import { API_URL, newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { one, q } from "../lib/db.mjs";

const r = new Results("M15 table orders");
const owner = await signedIn("owner");
const { main, branch } = seed.stores;

const call = async (tablet, method, path, body, headers = {}) => {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${tablet?.token ?? ""}`,
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
/** The database keeps a line's fields in its own order. */
const sorted = (lines) =>
  lines.map((row) => Object.fromEntries(Object.entries(row).sort(([a], [b]) => a.localeCompare(b))));
const code = (res) => [res.status, res.body.code];
async function pair(storeId, name, type, supports = ["table"]) {
  const dev = await owner.post("/pos-devices", { storeId, name, type });
  const deviceKey = `qa-key-${newId().replace(/-/g, "")}`;
  const res = await call(null, "POST", "/pos/pair", { code: dev.pairingCode, deviceKey, supports });
  return { id: dev.id, name, status: res.status, body: res.body, token: res.body.accessToken };
}
const line = (name, quantity = 1, unitPrice = 5000) => ({
  id: newId(),
  itemId: newId(),
  variantId: newId(),
  name,
  unitPrice,
  quantity,
  note: "",
});
const newBill = (name, lines = [line("Soup")]) => ({ id: newId(), name, version: 1, lines });
const path = (bill, what = "") => `/pos/table-bills/${bill.id}${what && `/${what}`}`;
const send = (tablet, { id: _id, ...bill }, id = _id) =>
  call(tablet, "PUT", `/pos/table-bills/${id}`, bill);
const takeBack = (tablet, bill) =>
  call(tablet, "POST", path(bill, "take-back"), { version: bill.version });
const open = (till, bill) => call(till, "POST", path(bill, "open"), {});
const giveBack = (till, bill, lines = bill.lines) =>
  call(till, "POST", path(bill, "send-back"), { version: bill.version, name: bill.name, lines });
const close = (till, bill, outcome = "paid", reason = undefined) =>
  call(till, "POST", path(bill, "close"), { version: bill.version, outcome, reason });
const look = async (tablet) => (await call(tablet, "GET", "/pos/kitchen/orders")).body;
const listed = async (tablet, bill) =>
  (await look(tablet)).tableBills.bills.find((row) => row.id === bill.id);
const toKitchen = async (tablet, bill, lines = bill.lines, number = 1) => {
  const items = lines.map(({ id, name, quantity }) => ({ id, name, quantity }));
  const order = { id: newId(), billId: bill.id, billName: bill.name, number, items };
  const res = await call(tablet, "POST", "/pos/kitchen/orders", order);
  if (res.status !== 200) throw new Error(JSON.stringify(res.body));
  return order;
};
const orderOf = async (tablet, order) =>
  (await look(tablet)).orders.find((row) => row.id === order.id);

await owner.put(`/stores/${main}/kitchen`, { enabled: true });
const counter = await pair(main, "M15 counter");
r.eq("M15-1a", "with no table tablet a till sees none of it", false, (await look(counter)).tableBills.inUse);
const table = await pair(main, "M15 table", "table");
const table2 = await pair(main, "M15 table 2", "table");
const counter2 = await pair(main, "M15 counter 2", "till");
const kitchen = await pair(main, "M15 kitchen", "kitchen");
const elsewhere = await pair(branch, "M15 branch till", "till");
r.eq("M15-1b", "the tablet knows it takes table orders", "table", table.body.device.type);
r.eq("M15-1c", "now a till does", true, (await look(counter)).tableBills.inUse);
r.eq("M15-1d", "the kitchen isn't told of bills", undefined, (await look(kitchen)).tableBills);
const old = await pair(main, "M15 old app", "table", undefined);
const old2 = await call(null, "POST", "/pos/pair", { code: "AAAA2222", deviceKey: "x".repeat(20) });
r.eq("M15-1e", "a wrong code is still just a wrong code", 400, old2.status);
r.eq("M15-1f", "an app that supports tables pairs", 200, old.status);
{
  const dev = await owner.post("/pos-devices", { storeId: main, name: "M15 older", type: "table" });
  const deviceKey = `qa-key-${newId().replace(/-/g, "")}`;
  const ask = (supports) =>
    call(null, "POST", "/pos/pair", { code: dev.pairingCode, deviceKey, supports });
  const refused = await ask(undefined);
  r.eq("M15-1g", "an older app gets no keys for a table tablet", [409, undefined], [refused.status, refused.body.accessToken]);
  r.eq("M15-1h", "and the same code works once it is updated", 200, (await ask(["table"])).status);
}

// --- What each kind of tablet may not do ---
{
  const some = newBill("Rights");
  const noTable = [
    ["GET", "/pos/sync/customers"],
    ["GET", "/pos/sync/payment-methods"],
    ["POST", "/pos/sales/batch", { sales: [] }],
    ["PUT", `/pos/catalogue/items/${newId()}/status`, { enabled: false }],
    ["POST", `/pos/kitchen/orders/${newId()}/cancel`, { itemIds: [newId()] }],
    ["POST", `/pos/kitchen/orders/${newId()}/start`, { itemIds: [newId()] }],
    ["POST", path(some, "open"), {}],
    ["POST", path(some, "close"), { version: 1, outcome: "paid" }],
    ["POST", path(some, "send-back"), { version: 1, name: "x", lines: [] }],
  ];
  for (const [method, url, body] of noTable) {
    const what = url.replace(/[0-9a-f-]{36}/, ":id");
    r.eq("M15-2a", `a table tablet can't ${method} ${what}`, [403, "WRONG_DEVICE"], code(await call(table, method, url, body)));
  }
  const { id: _id, ...body } = some;
  for (const tablet of [counter, kitchen]) {
    r.eq("M15-2b", `${tablet.name} can't send a table bill`, [403, "WRONG_DEVICE"], code(await call(tablet, "PUT", path(some), body)));
    r.eq("M15-2c", `${tablet.name} can't take one back`, 403, (await takeBack(tablet, some)).status);
  }
  r.eq("M15-2d", "the kitchen can't open one", 403, (await open(kitchen, some)).status);
  r.eq("M15-2e", "the till PIN's age can be read on a table tablet", 200, (await call(table, "GET", "/pos/till-pin")).status);
  const pin = await call(table, "POST", "/pos/sign-in", { pin: "0000" });
  r.eq("M15-2f", "and someone can try to sign in", true, [200, 403, 409].includes(pin.status));
  r.eq("M15-2g", "the catalogue asks a table tablet for the PIN, not for another tablet", [401, "SIGN_IN_REQUIRED"], code(await call(table, "GET", "/pos/sync/catalogue")));
}

// --- The usual way ---
{
  const bill = newBill("Table 4", [line("Soup"), line("Rice", 2)]);
  const order = await toKitchen(table, bill);
  r.eq("M15-3a", "before it is sent the counter sees neither bill nor order", [undefined, undefined], [await listed(counter, bill), await orderOf(counter, order)]);
  r.eq("M15-3b", "the table sends it", [200, "waiting"], [(await send(table, bill)).status, (await listed(table, bill))?.status]);
  const row = await listed(counter, bill);
  r.eq("M15-3c", "the counter sees what to charge and where from", ["Table 4", "M15 table", 2], [row.name, row.table.name, row.lines.length]);
  r.eq("M15-3d", "prices and quantities arrive as sent", sorted(bill.lines), sorted(row.lines));
  r.eq("M15-3e", "another store's till doesn't see it", undefined, await listed(elsewhere, bill));
  r.eq("M15-3f", "and can't open it", [404, "NOT_FOUND"], code(await open(elsewhere, bill)));
  r.eq("M15-3g", "another table tablet doesn't see it", undefined, await listed(table2, bill));
  r.eq("M15-3h", "and can't take it", [404, "NOT_FOUND"], code(await takeBack(table2, bill)));
  const names = (await look(table2)).tableBills.names;
  r.eq("M15-3i", "but is told that the name is in use", true, names.some((n) => n.name === "Table 4" && n.tablet === "M15 table"));
  r.eq("M15-3j", "the tablet itself isn't warned about its own", false, (await look(table)).tableBills.names.some((n) => n.tablet === "M15 table"));

  const got = await open(counter, bill);
  r.eq("M15-3k", "opening brings its kitchen orders along", [200, [order.id]], [got.status, got.body.orders.map((o) => o.id)]);
  r.eq("M15-3l", "opening again, after a lost answer, is fine", 200, (await open(counter, bill)).status);
  r.eq("M15-3m", "a second counter is told who has it", [409, "BILL_TAKEN"], code(await open(counter2, bill)));
  r.eq("M15-3n", "and sees that on its list", "M15 counter", (await listed(counter2, bill)).counter.name);
  r.eq("M15-3o", "the table can't take it back now", [409, "BILL_TAKEN"], code(await takeBack(table, bill)));
  r.eq("M15-3p", "nor change it", [409, "BILL_TAKEN"], code(await send(table, { ...bill, version: 2 })));

  const serve = (tablet, index) =>
    call(tablet, "POST", `/pos/kitchen/orders/${order.id}/items/served`, { itemIds: [order.items[index].id] });
  r.eq("M15-3q", "both see its kitchen order", [true, true], [!!(await orderOf(table, order)), !!(await orderOf(counter, order))]);
  r.eq("M15-3r", "a till that hasn't got the bill doesn't", undefined, await orderOf(counter2, order));
  r.eq("M15-3s", "nor may it serve", 404, (await serve(counter2, 0)).status);
  r.eq("M15-3t", "the table serves one dish", 200, (await serve(table, 0)).status);
  r.eq("M15-3u", "the counter cancels the other", 200, (await call(counter, "POST", `/pos/kitchen/orders/${order.id}/cancel`, { itemIds: [order.items[1].id] })).status);

  r.eq("M15-3v", "a till that hasn't got it can't close it", [409, "BILL_TAKEN"], code(await close(counter2, bill)));
  r.eq("M15-3w", "it is paid", [200, "paid"], [(await close(counter, bill)).status, (await call(table, "GET", path(bill))).body.status]);
  r.eq("M15-3x", "telling it twice changes nothing", 200, (await close(counter, bill)).status);
  r.eq("M15-3y", "a paid bill can't be voided after all", "paid", (await close(counter, bill, "voided")).body.status);
  r.eq("M15-3z", "it leaves every list", [undefined, undefined], [await listed(counter, bill), await listed(table, bill)]);
  for (const till of [counter, counter2]) {
    r.eq("M15-3za", `${till.name} can't open a paid bill`, [409, "BILL_CLOSED"], code(await open(till, bill)));
  }
  r.eq("M15-3zb", "the table can't send it again", [409, "BILL_CLOSED"], code(await send(table, { ...bill, version: 2 })));
}

// --- Back and forth ---
{
  const bill = newBill("Table 5", [line("Soup"), line("Tea")]);
  await send(table, bill);
  r.eq("M15-4a", "the table takes it back", [200, "taken"], [(await takeBack(table, bill)).status, (await call(table, "GET", path(bill))).body.status]);
  r.eq("M15-4b", "the answer to a lost one is the same", 200, (await takeBack(table, bill)).status);
  r.eq("M15-4c", "it is off the counter's list", undefined, await listed(counter, bill));
  r.eq("M15-4d", "a counter whose list is old can't open it", [409, "BILL_RETURNED"], code(await open(counter, bill)));
  await send(table, bill);
  r.eq("M15-4e", "a late copy of the first send doesn't bring it back", undefined, await listed(counter, bill));
  const more = { ...bill, version: 2, lines: [...bill.lines, line("Cake")] };
  await send(table, more);
  r.eq("M15-4f", "sent again with one more dish", 3, (await listed(counter, bill)).lines.length);

  await open(counter, more);
  const left = more.lines.slice(1);
  r.eq("M15-4g", "the counter gives it back without a dish", [200, "returned"], [(await giveBack(counter, more, left)).status, (await listed(table, bill)).status]);
  r.eq("M15-4h", "it is off every counter's list", undefined, await listed(counter, bill));
  r.eq("M15-4i", "the counter can't close it any more", [409, "BILL_TAKEN"], code(await close(counter, more)));
  const picked = await takeBack(table, more);
  r.eq("M15-4j", "the table gets it without that dish", sorted(left), sorted(picked.body.lines));
  const third = { ...more, version: 3, lines: left };
  await send(table, third);
  await giveBack(counter, more, []);
  r.eq("M15-4k", "a late repeat of giving it back changes nothing", ["waiting", 2], [(await listed(counter, bill)).status, (await listed(counter, bill)).lines.length]);
  await open(counter2, third);
  await close(counter, more);
  r.eq("M15-4l", "nor does a late payment of the earlier one", "open", (await listed(counter2, bill)).status);
  await close(counter2, third, "voided", "Guests left");
  const row = one(`SELECT status, void_reason FROM table_bills WHERE id = ${q(bill.id)}`);
  r.eq("M15-4m", "a voided bill keeps its reason", ["voided", "Guests left"], [row.status, row.void_reason]);
}

// --- Taken back before it ever arrived (the counter charged it by hand) ---
{
  const bill = newBill("Outage");
  r.eq("M15-5a", "taking back a bill the server never got works", 200, (await takeBack(table, bill)).status);
  await send(table, bill);
  r.eq("M15-5b", "and its copy, arriving late, is not charged again", undefined, await listed(counter, bill));
}

// --- At the same moment ---
{
  let twice = 0;
  let lost = 0;
  for (let i = 0; i < 25; i += 1) {
    const bill = newBill(`Race ${i}`);
    await Promise.all([send(table, bill), send(table, bill)]);
    const answers = await Promise.all([open(counter, bill), open(counter2, bill), takeBack(table, bill)]);
    const winners = answers.filter((res) => res.status === 200).length;
    if (winners > 1) twice += 1;
    if (winners === 0 || answers.some((res) => ![200, 409].includes(res.status))) lost += 1;
  }
  r.eq("M15-6a", "two counters and the table at once: never two owners", 0, twice);
  r.eq("M15-6b", "and always one", 0, lost);
}

// --- A tablet that is gone ---
{
  const bill = newBill("Left behind");
  await send(table, bill);
  await open(counter2, bill);
  await owner.post(`/pos-devices/${counter2.id}/revoke`, {});
  r.eq("M15-7a", "a bill on a switched-off till waits again", ["waiting", null], [(await listed(counter, bill)).status, (await listed(counter, bill)).counter]);
  r.eq("M15-7b", "and another till can open it", 200, (await open(counter, bill)).status);
  const back = newBill("Nobody there");
  await send(table2, back);
  await open(counter, back);
  await giveBack(counter, back);
  const kept = newBill("Taken home");
  await send(table2, kept);
  await takeBack(table2, kept);
  await owner.post(`/pos-devices/${table2.id}/revoke`, {});
  r.eq("M15-7c", "one given back to a tablet that is gone waits at the counter", "waiting", (await listed(counter, back))?.status);
  r.eq("M15-7d", "one its table had taken back doesn't", undefined, await listed(counter, kept));
  r.eq("M15-7e", "it can be opened and voided", [200, 200], [(await open(counter, back)).status, (await close(counter, back, "voided")).status]);
}

// --- A tablet switched off in Admin and paired again ---
{
  const till = await pair(main, "M15 till again");
  const waiter = await pair(main, "M15 table again", "table");
  const paid = newBill("Paid while off");
  await send(table, paid);
  await open(till, paid);
  const mine = newBill("Kept on the tablet");
  await send(waiter, mine);
  await takeBack(waiter, mine);
  r.eq("M15-7f", "an active tablet's bill can't be sent by another", 404, (await send(table, { ...mine, version: 2 })).status);
  await owner.post(`/pos-devices/${till.id}/revoke`, {});
  await owner.post(`/pos-devices/${waiter.id}/revoke`, {});
  const till2 = await pair(main, "M15 till again 2");
  const waiter2 = await pair(main, "M15 table again 2", "table");
  r.eq("M15-7g", "it can still tell that it was paid", [200, "paid"], [(await close(till2, paid)).status, (await call(table, "GET", path(paid))).body.status]);
  r.eq("M15-7h", "so no till is offered it again", undefined, await listed(counter, paid));
  r.eq("M15-7i", "and a bill still on the table tablet can be sent", "waiting", (await send(waiter2, { ...mine, version: 2 })).body.status);
  r.eq("M15-7j", "as its own", "M15 table again 2", (await listed(waiter2, mine)).table.name);
}

// --- Orders the counter adds, and who sees them ---
{
  const bill = newBill("Table 8");
  await toKitchen(table, bill);
  await send(table, bill);
  await open(counter, bill);
  const extra = await toKitchen(counter, bill, [line("Coffee")], 2);
  r.eq("M15-8a", "the table sees a dish the counter added", true, !!(await orderOf(table, extra)));
  await close(counter, bill);
  const unpaid = one(`SELECT count(*)::int AS n FROM kitchen_orders WHERE bill_id = ${q(bill.id)} AND paid_at IS NULL`).n;
  r.eq("M15-8b", "paying marks every order of the bill, whoever sent it", 0, unpaid);
  const own = newBill("Counter's own");
  const ownOrder = await toKitchen(counter, own);
  await call(table, "PUT", `/pos/kitchen/bills/${own.id}`, { paid: true });
  r.eq("M15-8c", "a table can't mark another tablet's order paid", false, (await orderOf(counter, ownOrder)).paid);
}

// --- Requests that aren't right ---
{
  const ok = newBill("Odd");
  const bad = [
    ["no dishes", { ...ok, lines: [] }],
    ["no name", { ...ok, name: "  " }],
    ["version 0", { ...ok, version: 0 }],
    ["half a dish", { ...ok, lines: [line("Soup", 0.5)] }],
    ["a negative price", { ...ok, lines: [line("Soup", 1, -100)] }],
    ["the same line twice", { ...ok, lines: [ok.lines[0], ok.lines[0]] }],
    ["201 lines", { ...ok, lines: Array.from({ length: 201 }, () => line("Soup")) }],
  ];
  for (const [what, bill] of bad) {
    r.eq("M15-9a", `a bill with ${what} is refused`, [400, "UNREADABLE"], code(await send(table, bill)));
  }
  r.eq("M15-9b", "a bill with 200 lines and long notes fits", 200, (await send(table, { ...ok, lines: Array.from({ length: 200 }, () => ({ ...line("Paneer butter masala, large"), note: "x".repeat(150) })) })).status);
  r.eq("M15-9c", "an id that isn't one is refused", 400, (await call(table, "GET", "/pos/table-bills/42")).status);
}

const ids = [counter, counter2, table, table2].map((d) => q(d.id)).join(",");
r.eq("M15-10", "none of it made a sale", 0, one(`SELECT count(*)::int AS n FROM sales WHERE pos_device_id IN (${ids})`).n);
process.exit(r.items.some((i) => i.verdict === "BUG") ? 1 : 0);
