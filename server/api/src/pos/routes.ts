import { createHash } from "node:crypto";
import type { Express, Request, Response } from "express";
import { hashPairingCode } from "../capabilities/posDevices/pairingCode";
import { switchOffPosDevice } from "../capabilities/posDevices/switchOff";
import { prisma } from "../shared/prisma";
import { runInTenantContext } from "../shared/tenantContext";
import {
  pairFailureLimiter,
  pairKeyFailureLimiter,
  posAuthLimiter,
  refreshFailureLimiter,
} from "./rateLimit";
import { getPosDevice, requireAnyPosDevice } from "./requirePosDevice";
import { POS_ACCESS_TTL_SECONDS, hashPosToken, newPosTokens } from "./tokens";

const BAD_CODE = "This code has expired or was already used. Ask admin for a new one.";
const NEEDS_PAIRING = "This till needs to be paired.";
const UPDATE_FIRST = "Update the ZenZoo app on this tablet first, then enter the code again.";
const SWITCHED_OFF = "This till has been switched off. Ask admin to pair it again.";

/** The random key the till makes once per pairing attempt, so a retry is told apart from a stranger. */
const KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/** A failure (the database being down, say) answers 503 instead of escaping to Express 4. */
function safe(handler: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      await handler(req, res);
    } catch (error) {
      console.error("[pos] request failed:", error);
      if (!res.headersSent) {
        res.status(503).json({ error: "Temporary problem, please try again." });
      }
    }
  };
}

/**
 * POST /pos/pair  { code, deviceKey, supports? }
 * Swaps a one-time pairing code for the till's first pair of tokens. If the reply is lost, the same
 * till asks again with the same code and key and gets a fresh pair (see redeem_pos_device_code).
 * `supports` lists the kinds of tablet the app knows besides till and kitchen. An older app would
 * act as a till on a table tablet's code and take payments, so it isn't given the tokens.
 */
async function pair(req: Request, res: Response): Promise<void> {
  res.set("Cache-Control", "no-store");
  const body = (req.body ?? {}) as Record<string, unknown>;
  const code = text(body.code);
  const deviceKey = text(body.deviceKey);
  if (!code || !deviceKey || !KEY_PATTERN.test(deviceKey)) {
    res.status(400).json({ error: "Enter the pairing code." });
    return;
  }

  const tokens = newPosTokens();
  const rows = await prisma.$queryRaw<
    {
      device_id: string;
      tenant_id: string;
      store_id: string;
      device_name: string;
      store_name: string;
    }[]
  >`
    SELECT * FROM redeem_pos_device_code(
      ${hashPairingCode(code)}::varchar,
      ${createHash("sha256").update(deviceKey).digest("hex")}::varchar,
      ${tokens.accessHash}::varchar,
      ${tokens.accessExpiresAt}::timestamptz,
      ${tokens.refreshHash}::varchar,
      ${tokens.refreshExpiresAt}::timestamptz
    )
  `;
  const row = rows[0];
  if (!row) {
    res.status(400).json({ error: BAD_CODE });
    return;
  }

  // Read after pairing: if this fails, the tablet asks again with the same code and key.
  const device = await runInTenantContext(
    { tenantId: row.tenant_id, userId: row.device_id },
    (tx) =>
      tx.pos_devices.findFirstOrThrow({
        where: { tenant_id: row.tenant_id, id: row.device_id },
        select: { device_type: true },
      }),
  );

  const supports = Array.isArray(body.supports) ? body.supports : [];
  if (device.device_type === "table" && !supports.includes("table")) {
    res.status(409).json({ error: UPDATE_FIRST });
    return;
  }

  res.status(200).json({
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresIn: POS_ACCESS_TTL_SECONDS,
    device: { id: row.device_id, name: row.device_name, type: device.device_type },
    store: { id: row.store_id, name: row.store_name },
  });
}

/**
 * POST /pos/token/refresh  { refreshToken }
 * Swaps a refresh token for a new pair. 401 means the till must be paired again: the token is
 * unknown or expired, the device was switched off, or an old refresh token came back late, which
 * means a copy was taken - the database then switches the whole device off. One that comes back
 * within a minute of the swap is taken for the till's own delayed request: 503, nothing changes.
 */
async function refresh(req: Request, res: Response): Promise<void> {
  res.set("Cache-Control", "no-store");
  const body = (req.body ?? {}) as Record<string, unknown>;
  const refreshToken = text(body.refreshToken);
  if (!refreshToken) {
    res.status(400).json({ error: "Send the refresh token." });
    return;
  }

  const tokens = newPosTokens();
  const rows = await prisma.$queryRaw<{ device_id: string; outcome: string }[]>`
    SELECT device_id, outcome FROM rotate_pos_refresh_token(
      ${hashPosToken(refreshToken)}::varchar,
      ${tokens.accessHash}::varchar,
      ${tokens.accessExpiresAt}::timestamptz,
      ${tokens.refreshHash}::varchar,
      ${tokens.refreshExpiresAt}::timestamptz
    )
  `;
  const row = rows[0];
  if (!row) {
    res.status(401).json({ error: NEEDS_PAIRING });
    return;
  }
  if (row.outcome === "late") {
    // Not a 401: that would make a till forget its pairing.
    res.status(503).json({ error: "Temporary problem, please try again." });
    return;
  }
  if (row.outcome !== "ok") {
    res.status(401).json({ error: SWITCHED_OFF });
    return;
  }

  res.status(200).json({
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresIn: POS_ACCESS_TTL_SECONDS,
  });
}

/**
 * POST /pos/disconnect
 * The tablet lets go of its pairing, to be paired again as something else. The same as switching it
 * off in Admin, whose list it then leaves.
 */
async function disconnect(req: Request, res: Response): Promise<void> {
  const { tenantId, deviceId } = getPosDevice(req);
  await runInTenantContext({ tenantId, userId: deviceId }, (tx) =>
    switchOffPosDevice(tx, tenantId, deviceId),
  );
  res.status(200).json({ ok: true });
}

/** The routes a paired (or about-to-be-paired) till uses. Nothing here needs a signed-in person. */
export function registerPosRoutes(app: Express): void {
  app.post("/pos/pair", posAuthLimiter, pairFailureLimiter, pairKeyFailureLimiter, safe(pair));
  app.post("/pos/token/refresh", posAuthLimiter, refreshFailureLimiter, safe(refresh));
  app.post("/pos/disconnect", requireAnyPosDevice, safe(disconnect));
}
