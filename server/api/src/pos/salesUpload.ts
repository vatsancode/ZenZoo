import express, { type ErrorRequestHandler, type Express, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { recordTillSale, type TillSaleResult } from "../capabilities/sales/recordTillSale";
import { getPosDevice, requirePosDevice } from "./requirePosDevice";

export const MAX_SALES_PER_UPLOAD = 20;
const MAX_UPLOAD = "1mb";

/** Each paired till may upload 60 times a minute - far above normal use. */
const uploadLimiter = rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => `till:${getPosDevice(req).deviceId}`,
  handler: (_req, res) => {
    res.set("Retry-After", "60");
    res.status(429).json({ error: "Too many uploads. Wait a minute and try again." });
  },
});

/**
 * POST /pos/sales/batch  { sales: [...] }
 * Saves the sales a paired till made, one after another, each in its own transaction, and answers
 * with one result per sale in the same order. Needs only the till's device token: sales must still
 * upload when nobody's PIN session is alive.
 */
async function upload(req: Request, res: Response): Promise<void> {
  res.set("Cache-Control", "no-store");
  const sales = (req.body as { sales?: unknown } | undefined)?.sales;
  if (!Array.isArray(sales)) {
    res.status(400).json({ error: "That upload couldn't be read." });
    return;
  }
  if (sales.length > MAX_SALES_PER_UPLOAD) {
    res.status(413).json({ error: `Send at most ${MAX_SALES_PER_UPLOAD} sales at a time.` });
    return;
  }

  const till = getPosDevice(req);
  const results: TillSaleResult[] = [];
  for (const sale of sales) results.push(await recordTillSale(till, sale));
  res.status(200).json({ results });
}

/** A body that is too large or isn't readable JSON. */
const unreadable: ErrorRequestHandler = (error, _req, res, next) => {
  const type = (error as { type?: string }).type;
  if (type === "entity.too.large") {
    res.status(413).json({ error: "That upload is too large." });
    return;
  }
  if (type === "entity.parse.failed") {
    res.status(400).json({ error: "That upload couldn't be read." });
    return;
  }
  next(error);
};

/**
 * Must be registered before the app-wide express.json(), whose limit (about 100 KB) is too small
 * for an upload. The till is checked first, so only a paired till's body is ever read.
 */
export function registerSalesUpload(app: Express): void {
  app.post(
    "/pos/sales/batch",
    requirePosDevice,
    uploadLimiter,
    express.json({ limit: MAX_UPLOAD }),
    async (req: Request, res: Response) => {
      try {
        await upload(req, res);
      } catch (error) {
        console.error("[pos] sales upload failed:", error);
        if (!res.headersSent) {
          res.status(503).json({ error: "Temporary problem, please try again." });
        }
      }
    },
    unreadable,
  );
}
