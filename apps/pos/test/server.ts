/** A pretend ZenZoo server: one owner PIN, and a list of the sales it has saved. */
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
  /** The keys the till has shown, in order: its access token, or the refresh token it swaps. */
  keysSeen: [] as string[],
};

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
