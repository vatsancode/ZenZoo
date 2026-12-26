// M14: orders between the tills and the kitchen screen (docs/kitchen-orders.md): sending, ticking,
// serving, cancelling, the push connection, and what each kind of tablet may not do.
import { API_URL, newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { bulkWrite, one, q } from "../lib/db.mjs";

const r = new Results("M14 kitchen orders");
const owner = await signedIn("owner");
const { main, branch } = seed.stores;

const call = async (tablet, method, path, body) => {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${tablet?.token ?? ""}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
async function pair(storeId, name, type) {
  const dev = await owner.post("/pos-devices", { storeId, name, type });
  const { body } = await call(null, "POST", "/pos/pair", {
    code: dev.pairingCode,
    deviceKey: `qa-key-${newId().replace(/-/g, "")}`,
  });
  return { id: dev.id, token: body.accessToken, type: body.device.type };
}
const item = (name, quantity = 1, note = "", category = undefined) => ({
  id: newId(),
  name,
  quantity,
  note,
  category,
});
const newOrder = (billName, items, over = {}) => ({
  id: newId(),
  billId: newId(),
  billName,
  number: 1,
  items,
  ...over,
});
const send = (till, order) => call(till, "POST", "/pos/kitchen/orders", order);
const list = async (tablet) => (await call(tablet, "GET", "/pos/kitchen/orders")).body;
const seen = async (tablet, id) => (await list(tablet)).orders.find((order) => order.id === id);
const tick = (tablet, order, index, done = true) =>
  call(tablet, "PUT", `/pos/kitchen/orders/${order.id}/items/${order.items[index].id}`, { done });
const all = (order) => ({ itemIds: order.items.map((one) => one.id) });
const act = (tablet, order, what, body = all(order)) =>
  call(tablet, "POST", `/pos/kitchen/orders/${order.id}/${what}`, body);
const count = (table, where) => one(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`).n;

const till = await pair(main, "M14 till");
const till2 = await pair(main, "M14 till 2", "till");
const kitchen = await pair(main, "M14 kitchen", "kitchen");
const kitchenB = await pair(branch, "M14 branch kitchen", "kitchen");
r.eq("M14-1a", "a tablet added without a type is a till", "till", till.type);
r.eq("M14-1b", "the kitchen tablet knows what it is", "kitchen", kitchen.type);
const devices = await owner.get(`/pos-devices?storeId=${main}`);
r.eq("M14-1c", "Admin sees its type", "kitchen", devices.find((d) => d.id === kitchen.id).type);
const badType = { storeId: main, name: "M14 bad", type: "bar" };
r.eq(
  "M14-1d",
  "another type is refused",
  400,
  (await owner.raw("POST", "/pos-devices", badType)).status,
);

// --- Off until the store switches it on ---
{
  const order = newOrder("Too early", [item("Soup")]);
  const refused = await send(till, order);
  r.eq(
    "M14-2a",
    "with the setting off an order is refused",
    [409, "KITCHEN_OFF"],
    [refused.status, refused.body.code],
  );
  r.eq("M14-2b", "and nothing is saved", 0, count("kitchen_orders", `id = ${q(order.id)}`));
  const cashier = await signedIn("cashier");
  const byCashier = await cashier.raw("PUT", `/stores/${main}/kitchen`, { enabled: true });
  r.eq("M14-2c", "a cashier can't switch it on", 403, byCashier.status);
  await owner.put(`/stores/${main}/kitchen`, { enabled: true });
  await owner.put(`/stores/${branch}/kitchen`, { enabled: true });
  const mine = (await owner.get("/stores")).stores.find((s) => s.id === main);
  r.eq("M14-2d", "Admin sees it is on", true, mine.kitchenEnabled);
  r.eq("M14-2e", "and so does the till", true, (await list(till)).enabled);
  const names = async (tablet) => (await list(tablet)).categories?.map((one) => one.name);
  const all = ["Grocery", "Others", "Stationery"];
  r.eq("M14-2f", "a kitchen gets its store's categories", all, await names(kitchen));
  r.eq("M14-2g", "a till has the menu already", undefined, await names(till));
}

// --- What each kind of tablet may not do ---
{
  const closed = [
    ["GET", "/pos/till-pin"],
    ["POST", "/pos/sign-in", { pin: "4826" }],
    ["GET", "/pos/sync/catalogue?items=x&variants=x"],
    ["GET", "/pos/sync/customers"],
    ["GET", "/pos/sync/payment-methods"],
    ["POST", "/pos/sales/batch", { sales: [] }],
    ["POST", "/pos/kitchen/orders", newOrder("From the kitchen", [item("Soup")])],
    ["PUT", `/pos/kitchen/bills/${newId()}`, { paid: true }],
  ];
  for (const [method, path, body] of closed) {
    const res = await call(kitchen, method, path, body);
    r.eq(
      "M14-3a",
      `the kitchen screen can't ${method} ${path.split("?")[0].slice(0, 34)}`,
      [403, "WRONG_DEVICE"],
      [res.status, res.body.code],
    );
  }
  const order = newOrder("Rights", [item("Soup")]);
  await send(till, order);
  r.eq("M14-3b", "a till can't start an order", 403, (await act(till, order, "start")).status);
  r.eq("M14-3c", "a till can't tick an item", 403, (await tick(till, order, 0)).status);
  r.eq(
    "M14-3d",
    "the kitchen can't mark it served",
    403,
    (await act(kitchen, order, "served")).status,
  );
  r.eq(
    "M14-3e",
    "the kitchen can't cancel",
    403,
    (await act(kitchen, order, "cancel", { itemIds: [order.items[0].id] })).status,
  );
  r.eq(
    "M14-3f",
    "no tablet, no orders",
    401,
    (await call(null, "GET", "/pos/kitchen/orders")).status,
  );
  r.eq(
    "M14-3g",
    "another store's kitchen doesn't see it",
    undefined,
    await seen(kitchenB, order.id),
  );
  r.eq("M14-3h", "and can't change it", 404, (await act(kitchenB, order, "ready")).status);
  r.eq("M14-3i", "another till can't serve it", 404, (await act(till2, order, "served")).status);
  r.eq(
    "M14-3j",
    "or take over its id",
    [409, "ID_TAKEN"],
    await send(till2, order).then((x) => [x.status, x.body.code]),
  );
  await act(till, order, "served");
}

// --- One order from start to finish ---
{
  const order = newOrder("Table 4", [item("Veg Biryani", 2, "Less spicy"), item("Butter Naan", 2)]);
  await send(till, order);
  const ticket = await seen(kitchen, order.id);
  r.eq(
    "M14-4a",
    "the kitchen sees it as new",
    ["Table 4", "new", false],
    [ticket.billName, ticket.status, ticket.paid],
  );
  r.eq(
    "M14-4b",
    "with its items, in order",
    [
      ["Veg Biryani", 2, "Less spicy"],
      ["Butter Naan", 2, ""],
    ],
    ticket.items.map((i) => [i.name, i.quantity, i.note]),
  );
  r.eq("M14-4c", "and no prices", false, JSON.stringify(ticket).toLowerCase().includes("price"));
  r.eq("M14-4d", "started", "preparing", (await act(kitchen, order, "start")).body.status);
  await tick(kitchen, order, 1);
  const half = await seen(till, order.id);
  r.eq(
    "M14-4e",
    "the till sees one of two done",
    ["preparing", [false, true]],
    [half.status, half.items.map((i) => i.done)],
  );
  r.eq(
    "M14-4f",
    "the last tick makes it ready",
    "ready",
    (await tick(kitchen, order, 0)).body.status,
  );
  r.eq(
    "M14-4g",
    "taking a tick back reopens it",
    "preparing",
    (await tick(kitchen, order, 0, false)).body.status,
  );
  r.eq(
    "M14-4h",
    "Mark ready ticks the rest",
    "ready",
    (await act(kitchen, order, "ready")).body.status,
  );
  r.eq("M14-4i", "served", "served", (await act(till, order, "served")).body.status);
  r.eq(
    "M14-4j",
    "served again (a lost answer) is fine",
    200,
    (await act(till, order, "served")).status,
  );
  r.eq(
    "M14-4k",
    "it leaves both screens",
    [undefined, undefined],
    [await seen(till, order.id), await seen(kitchen, order.id)],
  );
  r.eq(
    "M14-4l",
    "a late tick is told it is over",
    [409, "ORDER_CLOSED"],
    await tick(kitchen, order, 0, false).then((x) => [x.status, x.body.code]),
  );
}

// --- Sent twice, sent late ---
{
  const order = newOrder("Double tap", [item("Dal Tadka"), item("Roti", 4)]);
  const answers = await Promise.all(Array.from({ length: 10 }, () => send(till, order)));
  r.eq(
    "M14-5a",
    "ten copies at once are all accepted",
    true,
    answers.every((a) => a.status === 200 && a.body.items.length === 2),
  );
  r.eq(
    "M14-5b",
    "and saved once",
    [1, 2],
    [
      count("kitchen_orders", `id = ${q(order.id)}`),
      count("kitchen_order_items", `order_id = ${q(order.id)}`),
    ],
  );
  await owner.put(`/stores/${main}/kitchen`, { enabled: false });
  r.eq(
    "M14-5c",
    "a copy after switching off is still answered",
    200,
    (await send(till, order)).status,
  );
  r.eq(
    "M14-5d",
    "and the order can be finished",
    "ready",
    (await act(kitchen, order, "ready")).body.status,
  );
  await owner.put(`/stores/${main}/kitchen`, { enabled: true });
  await act(till, order, "served");

  const late = newOrder("Held up", [item("Idli")], { heldSeconds: 600 });
  await send(till, late);
  const { now, orders } = await list(kitchen);
  const waited = (Date.parse(now) - Date.parse(orders.find((o) => o.id === late.id).sentAt)) / 1000;
  r.eq(
    "M14-5e",
    "an order held 10 minutes by the internet shows 10 minutes",
    true,
    waited >= 600 && waited < 610,
  );
  await act(till, late, "served");
}

// --- Everybody at once ---
{
  const kitchen2 = await pair(main, "M14 kitchen 2", "kitchen");
  const orders = Array.from({ length: 12 }, (_, i) =>
    newOrder(
      `Rush ${i}`,
      Array.from({ length: 5 }, (_, n) => item(`Dish ${n}`)),
    ),
  );
  const sent = await Promise.all(orders.map((order, i) => send(i % 2 ? till : till2, order)));
  r.eq(
    "M14-6a",
    "two tills send 12 orders at once",
    true,
    sent.every((s) => s.status === 200),
  );
  const ticks = await Promise.all(
    orders.flatMap((order) =>
      order.items.map((_, n) => tick(n % 2 ? kitchen : kitchen2, order, n)),
    ),
  );
  r.eq(
    "M14-6b",
    "two cooks tick 60 items at once",
    true,
    ticks.every((t) => t.status === 200),
  );
  const after = (await list(kitchen)).orders.filter((o) => o.billName.startsWith("Rush"));
  r.eq(
    "M14-6c",
    "every order is ready, no tick lost",
    [12, true],
    [after.length, after.every((o) => o.status === "ready")],
  );
  r.eq(
    "M14-6d",
    "a till sees only its own",
    6,
    (await list(till)).orders.filter((o) => o.billName.startsWith("Rush")).length,
  );
  const race = await Promise.all(
    orders.flatMap((order, i) => [
      act(i % 2 ? till : till2, order, "served"),
      tick(kitchen, order, 0, false),
    ]),
  );
  r.eq(
    "M14-6e",
    "serving while a cook unticks gives only clear answers",
    true,
    race.every((x) => x.status === 200 || x.body.code === "ORDER_CLOSED"),
  );
  r.eq(
    "M14-6f",
    "and every one ends up served",
    0,
    count("kitchen_orders", `bill_name LIKE 'Rush%' AND served_at IS NULL`),
  );
}

// --- Cancelling ---
{
  const order = newOrder("Table 9", [item("Gobi 65"), item("Lassi"), item("Papad")]);
  await send(till, order);
  await tick(kitchen, order, 0);
  const cancel = (index) => act(till, order, "cancel", { itemIds: [order.items[index].id] });
  await cancel(1);
  const ticket = await seen(kitchen, order.id);
  r.eq(
    "M14-7a",
    "the kitchen still sees a cancelled item, marked",
    [false, true, false],
    ticket.items.map((i) => i.cancelled),
  );
  r.eq(
    "M14-7b",
    "ticking it is refused",
    [409, "ORDER_CLOSED"],
    await tick(kitchen, order, 1).then((x) => [x.status, x.body.code]),
  );
  r.eq(
    "M14-7c",
    "cancelling the last one cooking makes it ready",
    "ready",
    (await cancel(2)).body.status,
  );
  r.eq("M14-7d", "cancelling twice is fine", 200, (await cancel(2)).status);
  r.eq(
    "M14-7e",
    "an item from elsewhere is refused",
    404,
    (await act(till, order, "cancel", { itemIds: [newId()] })).status,
  );
  await cancel(0);
  r.eq(
    "M14-7f",
    "all cancelled: the kitchen still sees it",
    "cancelled",
    (await seen(kitchen, order.id)).status,
  );
  r.eq("M14-7g", "the till doesn't", undefined, await seen(till, order.id));
}

// --- Renamed, paid, forgotten ---
{
  const billId = newId();
  const first = newOrder("Bill 3", [item("Soup")], { billId });
  const second = newOrder("Bill 3", [item("Rice")], { billId, number: 2 });
  await send(till, first);
  await send(till, second);
  await call(till2, "PUT", `/pos/kitchen/bills/${billId}`, { name: "Not mine", paid: true });
  await call(till, "PUT", `/pos/kitchen/bills/${billId}`, { name: "Takeaway 2" });
  r.eq(
    "M14-8a",
    "a new name reaches both orders",
    ["Takeaway 2", "Takeaway 2"],
    [(await seen(kitchen, first.id)).billName, (await seen(kitchen, second.id)).billName],
  );
  r.eq("M14-8b", "another till can't mark it paid", false, (await seen(kitchen, first.id)).paid);
  await call(till, "PUT", `/pos/kitchen/bills/${billId}`, { paid: true });
  r.eq(
    "M14-8c",
    "paid but not cooked: still there, marked paid",
    ["new", true],
    await seen(kitchen, first.id).then((o) => [o.status, o.paid]),
  );
  await act(kitchen, first, "ready");
  const older = (minutes) =>
    bulkWrite(`UPDATE kitchen_orders SET paid_at = paid_at - interval '${minutes} minutes' WHERE bill_id = ${q(billId)};
               UPDATE kitchen_order_items SET done_at = done_at - interval '${minutes} minutes' WHERE order_id = ${q(first.id)}`);
  older(29);
  r.eq(
    "M14-8d",
    "29 minutes after ready and paid it is still there",
    "ready",
    (await seen(till, first.id))?.status,
  );
  older(2);
  r.eq(
    "M14-8e",
    "after 30 it is gone",
    [undefined, undefined],
    [await seen(till, first.id), await seen(kitchen, first.id)],
  );
  r.eq("M14-8f", "the one never cooked stays", "new", (await seen(kitchen, second.id))?.status);
  await act(till, second, "served");
}

// --- Two kitchens, one order ---
{
  const bar = await pair(main, "M14 bar", "kitchen");
  const drinks = { id: newId(), name: "Drinks" };
  const mains = { id: newId(), name: "Mains" };
  const order = newOrder("Table 6", [
    item("Veg Biryani", 2, "", mains),
    item("Lime Soda", 2, "", drinks),
    item("Cola", 1, "", drinks),
    item("No category"),
  ]);
  const only = (...indexes) => ({ itemIds: indexes.map((i) => order.items[i].id) });
  await send(till, order);
  const ticket = await seen(bar, order.id);
  r.eq(
    "M14-12a",
    "every kitchen gets the whole order, each dish with its category",
    ["Mains", "Drinks", "Drinks", undefined],
    ticket.items.map((i) => i.category?.name),
  );
  const started = (await act(bar, order, "start", only(1, 2))).body;
  r.eq(
    "M14-12b",
    "the bar starts only its own dishes",
    ["preparing", [false, true, true, false]],
    [started.status, started.items.map((i) => i.started)],
  );
  const half = (await act(bar, order, "ready", only(1, 2))).body;
  r.eq(
    "M14-12c",
    "the bar's Mark ready leaves the biryani",
    ["preparing", [false, true, true, false]],
    [half.status, half.items.map((i) => i.done)],
  );
  r.eq(
    "M14-12d",
    "the till sees 2 of 4 done",
    2,
    (await seen(till, order.id)).items.filter((i) => i.done).length,
  );
  r.eq(
    "M14-12e",
    "the other kitchen finishing makes it ready",
    "ready",
    (await act(kitchen, order, "ready", only(0, 3))).body.status,
  );
  r.eq(
    "M14-12f",
    "Mark ready without naming dishes is refused",
    400,
    (await act(bar, order, "ready", {})).status,
  );
  r.eq(
    "M14-12g",
    "a dish from another order is refused",
    404,
    (await act(bar, order, "ready", { itemIds: [newId()] })).status,
  );
  await act(till, order, "served");

  // Both kitchens press Mark ready at the same instant, 15 times over.
  const orders = Array.from({ length: 15 }, (_, i) =>
    newOrder(`Both ${i}`, [item("Rice", 1, "", mains), item("Cola", 1, "", drinks)]),
  );
  await Promise.all(orders.map((one) => send(till, one)));
  const both = await Promise.all(
    orders.flatMap((one) => [
      act(bar, one, "ready", { itemIds: [one.items[1].id] }),
      act(kitchen, one, "ready", { itemIds: [one.items[0].id] }),
    ]),
  );
  r.eq(
    "M14-12h",
    "both at once always work",
    true,
    both.every((x) => x.status === 200),
  );
  const after = (await list(till)).orders.filter((o) => o.billName.startsWith("Both"));
  r.eq(
    "M14-12i",
    "and every order ends up ready",
    [15, true],
    [after.length, after.every((o) => o.status === "ready")],
  );
  await Promise.all(orders.map((one) => act(till, one, "served")));
}

// --- Dishes served one at a time ---
{
  const order = newOrder("Table 3", [item("Dosa"), item("Coffee", 2), item("Paneer Roll")]);
  await send(till, order);
  await tick(kitchen, order, 0);
  const only = (...indexes) => ({ itemIds: indexes.map((i) => order.items[i].id) });
  const serve = (tablet, body) => act(tablet, order, "items/served", body);
  const states = (o) => [o.status, o.items.map((i) => i.served)];
  r.eq(
    "M14-13a",
    "one dish is served, the order stays",
    ["preparing", [true, false, false]],
    states((await serve(till, only(0))).body),
  );
  r.eq("M14-13b", "the same again is fine", 200, (await serve(till, only(0))).status);
  r.eq(
    "M14-13c",
    "the kitchen sees which one is out",
    ["preparing", [true, false, false]],
    states(await seen(kitchen, order.id)),
  );
  r.eq(
    "M14-13d",
    "it can't be unticked or cancelled any more",
    [
      [409, "ORDER_CLOSED"],
      [409, "ORDER_CLOSED"],
    ],
    [await tick(kitchen, order, 0, false), await act(till, order, "cancel", only(0))].map((x) => [
      x.status,
      x.body.code,
    ]),
  );
  r.eq(
    "M14-13e",
    "the kitchen and another till can't serve it",
    [403, 404],
    [(await serve(kitchen, only(1))).status, (await serve(till2, only(1))).status],
  );
  r.eq(
    "M14-13f",
    "a dish from another order, or none, is refused",
    [404, 400],
    [(await serve(till, { itemIds: [newId()] })).status, (await serve(till, {})).status],
  );
  const early = (await serve(till, only(1))).body;
  r.eq("M14-13g", "one the kitchen forgot to tick counts as cooked", true, early.items[1].done);
  r.eq(
    "M14-13h",
    "cancelling the only one left closes the order",
    "served",
    (await act(till, order, "cancel", only(2))).body.status,
  );
  r.eq(
    "M14-13i",
    "and it leaves both screens",
    [undefined, undefined],
    [await seen(till, order.id), await seen(kitchen, order.id)],
  );
  r.eq("M14-13j", "a late copy is still fine", 200, (await serve(till, only(1))).status);

  // Every dish of 10 orders served at the same instant, while the cook unticks them.
  const orders = Array.from({ length: 10 }, (_, i) =>
    newOrder(`Serve ${i}`, [item("Rice"), item("Dal"), item("Roti")]),
  );
  await Promise.all(orders.map((one) => send(till, one)));
  const answers = await Promise.all(
    orders.flatMap((one) =>
      one.items.flatMap((dish, n) => [
        act(till, one, "items/served", { itemIds: [dish.id] }),
        tick(kitchen, one, n, false),
      ]),
    ),
  );
  r.eq(
    "M14-13k",
    "all at once gives only clear answers",
    true,
    answers.every((x) => x.status === 200 || x.body.code === "ORDER_CLOSED"),
  );
  r.eq(
    "M14-13l",
    "and the last dish closed every order",
    0,
    count("kitchen_orders", `bill_name LIKE 'Serve%' AND served_at IS NULL`),
  );
}

// --- Requests that make no sense ---
{
  const good = () => newOrder("Bad", [item("Soup")]);
  const same = item("Soup");
  const bad = {
    "no items": { ...good(), items: [] },
    "no name": { ...good(), billName: "  " },
    "a zero quantity": { ...good(), items: [item("Soup", 0)] },
    "an odd id": { ...good(), id: "abc" },
    "the same line twice": { ...good(), items: [same, same] },
    "nothing at all": {},
  };
  for (const [what, body] of Object.entries(bad))
    r.eq("M14-9a", `${what} is refused`, 400, (await send(till, body)).status);
  r.eq(
    "M14-9b",
    "a tick without yes or no is refused",
    400,
    (await call(kitchen, "PUT", `/pos/kitchen/orders/${newId()}/items/${newId()}`, {})).status,
  );
  const long = newOrder("N".repeat(400), [item("Soup", 1.5, `x\u0000${"y".repeat(5000)}`)]);
  long.id = long.id.toUpperCase();
  const saved = await send(till, long);
  r.eq(
    "M14-9c",
    "a very long note is cut, not refused",
    [200, 500, 1.5, 100],
    [
      saved.status,
      saved.body.items?.[0].note.length,
      saved.body.items?.[0].quantity,
      saved.body.billName?.length,
    ],
  );
  await act(till, long, "served");
}

// --- The push connection ---
{
  const connect = async (tablet) => {
    const stop = new AbortController();
    const res = await fetch(`${API_URL}/pos/kitchen/events`, {
      headers: { authorization: `Bearer ${tablet.token}` },
      signal: stop.signal,
    });
    const line = {
      type: res.headers.get("content-type").split(";")[0],
      changed: 0,
      at: 0,
      over: false,
      stop: () => stop.abort(),
    };
    (async () => {
      const text = new TextDecoder();
      for await (const part of res.body) {
        line.changed += text.decode(part).split("event: changed").length - 1;
        line.at = performance.now();
      }
    })()
      .catch(() => {})
      .finally(() => (line.over = true));
    return line;
  };
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const k = await connect(kitchen);
  const t = await connect(till);
  const other = await connect(kitchenB);
  await wait(200);
  r.eq(
    "M14-10a",
    "a tablet is told to look as soon as it connects",
    ["text/event-stream", 1, 1],
    [k.type, k.changed, t.changed],
  );

  const order = newOrder("Pushed", [item("Soup"), item("Rice")]);
  const before = performance.now();
  await send(till, order);
  await wait(200);
  r.eq(
    "M14-10b",
    "an order reaches the kitchen without it asking",
    [2, true],
    [k.changed, k.at - before < 200],
  );
  await tick(kitchen, order, 0);
  await wait(100);
  r.eq("M14-10c", "a tick reaches the till", 3, t.changed);
  r.eq("M14-10d", "another store hears nothing", 1, other.changed);

  const again = await connect(kitchen);
  await wait(200);
  r.eq(
    "M14-10e",
    "connecting again closes the tablet's old connection",
    [true, false],
    [k.over, again.over],
  );
  await act(till, order, "served");
  await wait(100);
  r.eq("M14-10f", "and the new one works", 2, again.changed);

  // Tablets coming and going while orders pour in must not hurt the server.
  let going = true;
  const churn = Promise.all(
    [kitchen, till2].map(async (tablet) => {
      while (going) (await connect(tablet)).stop();
    }),
  );
  for (let i = 0; i < 40; i += 1) {
    const extra = newOrder(`Churn ${i}`, [item("Soup")]);
    await send(till, extra);
    await act(till, extra, "served");
  }
  going = false;
  await churn;
  r.eq(
    "M14-10g",
    "the server is fine after hundreds of dropped connections",
    200,
    (await fetch(`${API_URL}/health`)).status,
  );
  r.eq("M14-10h", "and the till never lost its own", false, t.over);
  for (const line of [t, other, again]) line.stop();
}

r.eq(
  "M14-11",
  "none of it made a sale",
  0,
  count("sales", `pos_device_id IN (${[till, till2].map((d) => q(d.id)).join(",")})`),
);
process.exit(r.items.some((i) => i.verdict === "BUG") ? 1 : 0);
