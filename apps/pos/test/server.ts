interface PretendOrder {
  id: string;
  billId: string;
  billName: string;
  number: number;
  heldSeconds: number;
  paid: boolean;
  status: string;
  items: {
    id: string;
    name: string;
    done?: boolean;
    started?: boolean;
    cancelled?: boolean;
    served?: boolean;
  }[];
}

/** A table's bill, as the server keeps it (docs/table-orders.md). */
export interface PretendTableBill {
  id: string;
  version: number;
  name: string;
  lines: unknown[];
  status: string;
  sentAt: string;
  table: { id: string; name: string };
  counter: { id: string; name: string } | null;
}

/** A pretend ZenZoo server: one owner PIN, and the sales and kitchen orders it has saved. */
export const server = {
  online: true,
  /** The connection opens but no answer ever comes, as on bad Wi-Fi. */
  hanging: false,
  /** What an answer looks like when the server itself is in trouble. */
  failing: false,
  /** The till has been switched off in Admin, or its keys have run out. */
  tillRefused: false,
  pin: "4826",
  pinSetAt: "2026-12-01T00:00:00.000Z",
  milkPrice: 3000,
  sales: new Map<string, unknown>(),
  calls: [] as string[],
  /** The next answer is lost on its way back, though the server did what was asked. */
  loseNextAnswer: false,
  kitchenOn: true,
  kitchen: new Map<string, PretendOrder>(),
  tableBills: new Map<string, PretendTableBill>(),
  tablesInUse: false,
  /** The tablet that is asking: this server doesn't look at keys. */
  asking: { id: "table-1", name: "Tables 1", type: "table" },
  /** What each table bill was told, in order: "PUT", "take-back", "open"... */
  billCalls: [] as string[],
  categories: [
    { id: "bakes", name: "Bakes" },
    { id: "drinks", name: "Drinks" },
  ],
  /** The keys the till has shown, in order: its access token, or the refresh token it swaps. */
  keysSeen: [] as string[],
};

/** The kitchen's part of the pretend server (the real one is tested by qa/flows/m14). */
function kitchen(method: string, path: string, body: Record<string, never>) {
  const [, , , what, id, action] = path.split("/");
  if (method === "GET") {
    const orders = [...server.kitchen.values()].filter(
      (order) => !["served", "cancelled"].includes(order.status),
    );
    const now = new Date().toISOString();
    const bills = [...server.tableBills.values()].filter((bill) =>
      server.asking.type === "table"
        ? !["taken", "paid", "voided"].includes(bill.status)
        : ["waiting", "open"].includes(bill.status),
    );
    const tableBills = { inUse: server.tablesInUse, bills, names: [] };
    return json(200, {
      enabled: server.kitchenOn,
      now,
      orders,
      categories: server.categories,
      tableBills,
    });
  }
  if (what === "bills") {
    for (const order of server.kitchen.values()) {
      if (order.billId !== id) continue;
      if (body.name) order.billName = body.name;
      if (body.paid) order.paid = true;
    }
    return json(200, { ok: true });
  }
  if (!id) {
    const sent = body as unknown as PretendOrder;
    if (!server.kitchen.has(sent.id)) {
      if (!server.kitchenOn) {
        return json(409, { error: "Kitchen orders are switched off.", code: "KITCHEN_OFF" });
      }
      const blank = {
        note: "",
        category: null,
        started: false,
        done: false,
        cancelled: false,
        served: false,
      };
      server.kitchen.set(sent.id, {
        ...sent,
        paid: false,
        status: "new",
        items: sent.items.map((item) => ({ ...blank, ...item })),
      });
    }
    return json(200, server.kitchen.get(sent.id));
  }
  const order = server.kitchen.get(id);
  if (!order) return json(404, { error: "That order isn't here.", code: "NOT_FOUND" });
  if (["served", "cancelled"].includes(order.status) && action !== "served") {
    return json(409, { error: "This order was already closed.", code: "ORDER_CLOSED" });
  }
  if (action === "served") order.status = "served";
  const servesItems = action === "items" && path.endsWith("/items/served");
  if (servesItems) {
    for (const item of order.items) {
      if ((body.itemIds as string[]).includes(item.id) && !item.cancelled) {
        Object.assign(item, { started: true, done: true, served: true });
      }
    }
    if (order.items.every((item) => item.cancelled || item.served)) order.status = "served";
  }
  if (!servesItems && ["start", "ready", "items"].includes(action ?? "")) {
    const ids = action === "items" ? [path.split("/")[6]!] : (body.itemIds as string[]);
    for (const item of order.items.filter((one) => ids.includes(one.id))) {
      if (action === "items") item.done = Boolean(body.done);
      if (action === "ready") item.done = true;
      item.started = item.started || action === "start" || Boolean(item.done);
    }
  }
  if (action === "cancel") {
    for (const item of order.items) {
      if ((body.itemIds as string[]).includes(item.id)) item.cancelled = true;
    }
    if (order.items.every((item) => item.cancelled)) order.status = "cancelled";
    else if (order.items.every((item) => item.cancelled || item.served)) order.status = "served";
  }
  return json(200, order);
}

/** The table bills' part (the real one is tested by qa/flows/m15). */
function tableBills(method: string, path: string, body: Record<string, never>) {
  const [, , , id, action] = path.split("/") as [string, string, string, string, string?];
  const bill = server.tableBills.get(id);
  if (method === "GET") {
    return bill ? json(200, bill) : json(404, { error: "Not here.", code: "NOT_FOUND" });
  }
  server.billCalls.push(action ?? method);
  const { version, name, lines } = body as unknown as PretendTableBill;
  const taken = (who: string) =>
    json(409, { error: `${who} has this bill open.`, code: "BILL_TAKEN" });
  const put = (changes: Partial<PretendTableBill>) => {
    const { id: tableId, name: tableName } = server.asking;
    const blank = { id, version: 1, name: "", lines: [], status: "waiting", counter: null };
    const sentAt = new Date().toISOString();
    const table = { id: tableId, name: tableName };
    const next = { ...blank, sentAt, table, ...bill, ...changes };
    server.tableBills.set(id, next);
    return json(200, action === "open" ? { ...next, orders: ordersOf(id) } : next);
  };
  if (!action) {
    if (bill && version <= bill.version) return json(200, bill);
    if (bill?.counter) return taken(bill.counter.name);
    return put({ version, name, lines, status: "waiting" });
  }
  if (action === "take-back") {
    if (bill?.counter) return taken(bill.counter.name);
    return put({ version, status: "taken" });
  }
  if (!bill) return json(404, { error: "Not here.", code: "NOT_FOUND" });
  const { id: tillId, name: tillName } = server.asking;
  if (action === "open") {
    if (bill.counter && bill.counter.id !== tillId) return taken(bill.counter.name);
    return put({ status: "open", counter: { id: tillId, name: tillName } });
  }
  if (action === "send-back") return put({ status: "returned", counter: null, name, lines });
  return put({ status: (body as unknown as { outcome: string }).outcome });
}

const ordersOf = (billId: string) =>
  [...server.kitchen.values()].filter((order) => order.billId === billId);

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

globalThis.fetch = (async (input: string, init: RequestInit = {}) => {
  const path = new URL(input).pathname;
  if (!server.online) throw new TypeError("Network request failed");
  server.calls.push(path);
  const access = new Headers(init.headers).get("Authorization")?.replace("Bearer ", "");
  if (access) server.keysSeen.push(access);
  if (server.hanging) {
    return new Promise<Response>((_, reject) => {
      init.signal?.addEventListener("abort", () => reject(new Error("Aborted")));
    });
  }
  if (server.failing) return json(503, { error: "Temporary problem, please try again." });
  if (server.tillRefused) return json(401, { error: "This till has been switched off." });
  const body = init.body ? (JSON.parse(String(init.body)) as Record<string, never>) : {};
  if (path.startsWith("/pos/kitchen/") || path.startsWith("/pos/table-bills/")) {
    const part = path.startsWith("/pos/kitchen/") ? kitchen : tableBills;
    const answer = part(init.method ?? "GET", path, body);
    if (!server.loseNextAnswer) return answer;
    server.loseNextAnswer = false;
    throw new TypeError("Network request failed");
  }
  switch (path) {
    case "/pos/token/refresh":
      server.keysSeen.push(String(body.refreshToken));
      return json(200, { accessToken: "a2", refreshToken: "r2", expiresIn: 3600 });
    case "/pos/sign-in":
      if (body.pin !== server.pin) return json(403, { error: "Wrong PIN. 4 tries left." });
      return json(200, {
        sessionToken: "s",
        expiresIn: 12 * 3600,
        staff: { id: "m1", name: "Owner", role: "Owner" },
        receiptPrefix: "T1",
        pinSetAt: server.pinSetAt,
      });
    case "/pos/disconnect":
      return json(200, { ok: true });
    case "/pos/till-pin":
      return json(200, { pinSetAt: server.pinSetAt });
    case "/pos/sync/catalogue": {
      const updatedAt = "2026-12-25T00:00:00.000000Z";
      const milk = { id: "milk", name: "Milk", enabled: true, updatedAt };
      return json(200, {
        items: [{ ...milk, categoryId: "dairy", kind: "product", pricing: "fixed", forSale: true }],
        variants: [
          { ...milk, id: "milk-1", itemId: "milk", sku: "890", pricePaise: server.milkPrice },
        ],
        categories: [{ id: "dairy", name: "Dairy", parentId: null, updatedAt }],
        next: { items: `${updatedAt}|milk`, variants: `${updatedAt}|milk-1` },
        hasMore: false,
      });
    }
    case "/pos/sync/customers":
      return json(200, { customers: [], next: "", hasMore: false });
    case "/pos/sync/payment-methods":
      return json(200, { methods: [] });
    case "/pos/sales/batch": {
      const sales = body.sales as unknown as { id: string; receiptNumber: string }[];
      return json(200, {
        results: sales.map((sale) => {
          const seen = server.sales.has(sale.id);
          server.sales.set(sale.id, sale);
          return {
            id: sale.id,
            result: seen ? "already_saved" : "saved",
            saleNumber: sale.receiptNumber,
            flags: [],
          };
        }),
      });
    }
    default:
      return json(404, { error: "Not in this pretend server." });
  }
}) as typeof fetch;
