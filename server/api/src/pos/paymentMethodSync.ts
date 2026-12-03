import type { Express, Request, Response } from "express";
import { pullTillPaymentMethods } from "../capabilities/reads/pullTillPaymentMethods";
import { getPosDevice } from "./requirePosDevice";
import { getTillActor, requireTillSession } from "./requireTillSession";

/**
 * GET /pos/sync/payment-methods
 * The payment methods of the till's own store, which it keeps a copy of. Needs a paired till and a
 * signed-in person with POS access.
 */
async function pullPaymentMethods(req: Request, res: Response): Promise<void> {
  res.set("Cache-Control", "no-store");
  const result = await pullTillPaymentMethods.execute(getTillActor(req), {
    storeId: getPosDevice(req).storeId,
  });
  if (!result.ok) {
    const status = result.error.code === "PERMISSION_DENIED" ? 403 : 503;
    res.status(status).json({ error: result.error.message, code: result.error.code });
    return;
  }
  res.status(200).json(result.data);
}

export function registerPaymentMethodSync(app: Express): void {
  app.get("/pos/sync/payment-methods", requireTillSession, async (req: Request, res: Response) => {
    try {
      await pullPaymentMethods(req, res);
    } catch (error) {
      console.error("[pos] payment method pull failed:", error);
      if (!res.headersSent) {
        res.status(503).json({ error: "Temporary problem, please try again." });
      }
    }
  });
}
