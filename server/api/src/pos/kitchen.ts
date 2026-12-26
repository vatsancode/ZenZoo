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
  serveKitchenOrder,
  startKitchenItems,
  tickKitchenItem,
  updateKitchenBill,
} from "../capabilities/kitchen/orders";
import { kitchenEvents } from "./kitchenEvents";
import {
  getPosDevice,
  requireAnyPosDevice,
  requireKitchenDevice,
  requirePosDevice,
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
      } else if (error instanceof KitchenError) {
        res.status(error.status).json({ error: error.message, code: error.code });
      } else {
        console.error("[pos] kitchen request failed:", error);
        res.status(503).json({ error: "Temporary problem, please try again." });
      }
    }
  };
}

/** Kitchen orders (docs/kitchen-orders.md): what the till does, what the kitchen does, and both. */
export function registerKitchen(app: Express): void {
  const either = [requireAnyPosDevice, limiter];
  const till = [requirePosDevice, limiter];
  const kitchen = [requireKitchenDevice, limiter];

  app.get(
    "/pos/kitchen/orders",
    either,
    answer((req) => listKitchenOrders(getPosDevice(req))),
  );
  app.get("/pos/kitchen/events", either, kitchenEvents);

  app.post(
    "/pos/kitchen/orders",
    till,
    answer((req) => sendKitchenOrder(getPosDevice(req), read(kitchenOrderSchema, req.body))),
  );
  app.post(
    "/pos/kitchen/orders/:id/served",
    till,
    answer((req) => serveKitchenOrder(getPosDevice(req), idOf(req))),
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
    till,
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
}
