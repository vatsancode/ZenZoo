/** A pretend ZenZoo server: one owner PIN, and a list of the sales it has saved. */
export const server = {
  online: true,
  /** What an answer looks like when the server itself is in trouble. */
  failing: false,
  /** The till has been switched off in Admin, or its keys have run out. */
  tillRefused: false,
  pin: "4826",
  pinSetAt: "2026-12-01T00:00:00.000Z",
  sales: new Map<string, unknown>(),
  calls: [] as string[],
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

globalThis.fetch = (async (input: string, init: RequestInit = {}) => {
  const path = new URL(input).pathname;
  if (!server.online) throw new TypeError("Network request failed");
  server.calls.push(path);
  if (server.failing) return json(503, { error: "Temporary problem, please try again." });
  if (server.tillRefused) return json(401, { error: "This till has been switched off." });
  const body = init.body ? (JSON.parse(String(init.body)) as Record<string, never>) : {};
  switch (path) {
    case "/pos/token/refresh":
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
