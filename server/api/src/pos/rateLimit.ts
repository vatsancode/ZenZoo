import type { Request, Response } from "express";
import { rateLimit } from "express-rate-limit";

/**
 * Limits for the endpoints a till uses before it is signed in. Anyone on the internet can reach
 * them, so guessing is the thing to stop: a pairing code is 40 bits and lives 15 minutes, which is
 * out of reach at these rates. Counts live in this server's memory (fine for one API server).
 * Starting values - revisit with real traffic.
 */
const WINDOW_MS = 60_000;

function tooManyRequests(_req: Request, res: Response): void {
  res.set("Retry-After", String(WINDOW_MS / 1000));
  res.status(429).json({ error: "Too many tries. Wait a minute and try again." });
}

function failureLimiter(limit: number, keyGenerator?: (req: Request) => string) {
  return rateLimit({
    ...(keyGenerator ? { keyGenerator } : {}),
    windowMs: WINDOW_MS,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    requestWasSuccessful: (_req, res) => res.statusCode < 400,
    handler: tooManyRequests,
  });
}

/** Wrong codes per address. A good pairing never counts, so a shop sharing one Wi-Fi is not hurt. */
export const pairFailureLimiter = failureLimiter(10);

/** Failed refreshes per address (unknown or expired refresh tokens). */
export const refreshFailureLimiter = failureLimiter(20);

/** Any request at all, so these endpoints can't be used to hammer the database. */
export const posAuthLimiter = rateLimit({
  windowMs: WINDOW_MS,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: tooManyRequests,
});

/**
 * Wrong codes per till, counted by the random key the till sends with every pairing attempt, so two
 * tills on the same shop Wi-Fi don't share a count. A stranger can change the key to dodge this, so
 * it only adds to the per-address limit above and never replaces it.
 */
export const pairKeyFailureLimiter = failureLimiter(5, (req) => {
  const key = (req.body as { deviceKey?: unknown } | undefined)?.deviceKey;
  return `key:${typeof key === "string" ? key.slice(0, 128) : "none"}`;
});
