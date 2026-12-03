import type { Express, Request, Response } from "express";
import { pullTillCustomers } from "../capabilities/reads/pullTillCustomers";
import { getTillActor, requireTillSession } from "./requireTillSession";
import { cursorParam, REPLAY_SECONDS } from "./syncCursor";

/**
 * GET /pos/sync/customers?after=<cursor>&replay=1
 * The customers the till keeps its own copy of, so one can be found with no connection. Needs a
 * paired till and a signed-in person with POS access.
 */
async function pullCustomers(req: Request, res: Response): Promise<void> {
  res.set("Cache-Control", "no-store");
  const after = cursorParam(req.query.after);
  if (!after) {
    res.status(400).json({ error: "That sync position is not valid." });
    return;
  }
  const result = await pullTillCustomers.execute(getTillActor(req), {
    after,
    replaySeconds: req.query.replay === "1" ? REPLAY_SECONDS : 0,
  });
  if (!result.ok) {
    const status = result.error.code === "PERMISSION_DENIED" ? 403 : 503;
    res.status(status).json({ error: result.error.message, code: result.error.code });
    return;
  }
  res.status(200).json(result.data);
}

export function registerCustomerSync(app: Express): void {
  app.get("/pos/sync/customers", requireTillSession, async (req: Request, res: Response) => {
    try {
      await pullCustomers(req, res);
    } catch (error) {
      console.error("[pos] customer pull failed:", error);
      if (!res.headersSent) {
        res.status(503).json({ error: "Temporary problem, please try again." });
      }
    }
  });
}
