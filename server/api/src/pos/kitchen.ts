import type { Express, Request, RequestHandler, Response } from "express";
import { rateLimit } from "express-rate-limit";
import type { ZodType } from "zod";
import {
  kitchenBillSchema,
  kitchenItemsSchema,
  kitchenId,
  kitchenOrderSchema,
  kitchenTickSchema,
} from "../capabilities/kitchen/input";
import {
  cancelKitchenItems,
  finishKitchenItems,
  KitchenError,
  listKitchenOrders,
  sendKitchenOrder,
  serveKitchenItems,
  serveKitchenOrder,
  startKitchenItems,
  tickKitchenItem,
  updateKitchenBill,
} from "../capabilities/kitchen/orders";
import {
  closeTableBill,
  getTableBill,
  listTableBills,
  openTableBill,
  sendBackTableBill,
  sendTableBill,
  TableBillError,
  takeBackTableBill,
} from "../capabilities/tableBills/bills";
import {
  closeSchema,
  sendBackSchema,
  tableBillSchema,
  takeBackSchema,
} from "../capabilities/tableBills/input";
import { kitchenEvents } from "./kitchenEvents";
import {
  getPosDevice,
  requireAnyPosDevice,
  requireKitchenDevice,
  requireOrderingDevice,
  requirePosDevice,
  requireTableDevice,
} from "./requirePosDevice";

/** Far above normal use: a busy kitchen ticks a few items a second at most. */
const limiter = rateLimit({
  windowMs: 60_000,
  limit: 600,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => `kitchen:${getPosDevice(req).deviceId}`,
  handler: (_req, res) => {
    res.set("Retry-After", "60");
    res.status(429).json({ error: "Too many requests. Wait a minute and try again." });
  },
});

/** The request isn't in the agreed shape. Sending it again won't help. */
class UnreadableError extends Error {}

function read<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new UnreadableError();
  return result.data;
}

const idOf = (req: Request) => read(kitchenId, req.params.id);
const itemIdsOf = (req: Request) => read(kitchenItemsSchema, req.body).itemIds;

/** Answers with what `handle` returns, or the matching error. */
function answer(handle: (req: Request) => Promise<object>): RequestHandler {
  return async (req: Request, res: Response): Promise<void> => {
    res.set("Cache-Control", "no-store");
    try {
      res.status(200).json(await handle(req));
    } catch (error) {
      if (error instanceof UnreadableError) {
        res.status(400).json({ error: "That request couldn't be read.", code: "UNREADABLE" });
      } else if (error instanceof KitchenError || error instanceof TableBillError) {
        res.status(error.status).json({ error: error.message, code: error.code });
      } else {
        console.error("[pos] kitchen request failed:", error);
        res.status(503).json({ error: "Temporary problem, please try again." });
      }
    }
  };
}

/** The open orders and, for a till or table tablet, the bills between them: one look for both. */
async function ordersAndBills(req: Request): Promise<object> {
  const device = getPosDevice(req);
  const orders = await listKitchenOrders(device);
  if (device.deviceType === "kitchen") return orders;
  return { ...orders, tableBills: await listTableBills(device) };
}

/**
 * Kitchen orders (docs/kitchen-orders.md): what the till does, what the kitchen does, and both.
 * With them the bills that table tablets send to the counter (docs/table-orders.md).
 */
export function registerKitchen(app: Express): void {
  const either = [requireAnyPosDevice, limiter];
  const ordering = [requireOrderingDevice, limiter];
  const table = [requireTableDevice, limiter];
  const till = [requirePosDevice, limiter];
  const kitchen = [requireKitchenDevice, limiter];

  app.get("/pos/kitchen/orders", either, answer(ordersAndBills));
  app.get("/pos/kitchen/events", either, kitchenEvents);

  app.post(
    "/pos/kitchen/orders",
    ordering,
    answer((req) => sendKitchenOrder(getPosDevice(req), read(kitchenOrderSchema, req.body))),
  );
  app.post(
    "/pos/kitchen/orders/:id/served",
    ordering,
    answer((req) => serveKitchenOrder(getPosDevice(req), idOf(req))),
  );
  app.post(
    "/pos/kitchen/orders/:id/items/served",
    ordering,
    answer((req) => serveKitchenItems(getPosDevice(req), idOf(req), itemIdsOf(req))),
  );
  app.post(
    "/pos/kitchen/orders/:id/cancel",
    till,
    answer((req) =>
      cancelKitchenItems(getPosDevice(req), idOf(req), read(kitchenItemsSchema, req.body).itemIds),
    ),
  );
  app.put(
    "/pos/kitchen/bills/:id",
    ordering,
    answer(async (req) => {
      await updateKitchenBill(getPosDevice(req), idOf(req), read(kitchenBillSchema, req.body));
      return { ok: true };
    }),
  );

  app.post(
    "/pos/kitchen/orders/:id/start",
    kitchen,
    answer((req) => startKitchenItems(getPosDevice(req), idOf(req), itemIdsOf(req))),
  );
  app.post(
    "/pos/kitchen/orders/:id/ready",
    kitchen,
    answer((req) => finishKitchenItems(getPosDevice(req), idOf(req), itemIdsOf(req))),
  );
  app.put(
    "/pos/kitchen/orders/:id/items/:itemId",
    kitchen,
    answer((req) =>
      tickKitchenItem(
        getPosDevice(req),
        idOf(req),
        read(kitchenId, req.params.itemId),
        read(kitchenTickSchema, req.body).done,
      ),
    ),
  );

  app.get(
    "/pos/table-bills/:id",
    table,
    answer((req) => getTableBill(getPosDevice(req), idOf(req))),
  );
  app.put(
    "/pos/table-bills/:id",
    table,
    answer((req) => sendTableBill(getPosDevice(req), idOf(req), read(tableBillSchema, req.body))),
  );
  app.post(
    "/pos/table-bills/:id/take-back",
    table,
    answer((req) =>
      takeBackTableBill(getPosDevice(req), idOf(req), read(takeBackSchema, req.body).version),
    ),
  );
  app.post(
    "/pos/table-bills/:id/open",
    till,
    answer((req) => openTableBill(getPosDevice(req), idOf(req))),
  );
  app.post(
    "/pos/table-bills/:id/send-back",
    till,
    answer((req) =>
      sendBackTableBill(getPosDevice(req), idOf(req), read(sendBackSchema, req.body)),
    ),
  );
  app.post(
    "/pos/table-bills/:id/close",
    till,
    answer((req) => closeTableBill(getPosDevice(req), idOf(req), read(closeSchema, req.body))),
  );
}
