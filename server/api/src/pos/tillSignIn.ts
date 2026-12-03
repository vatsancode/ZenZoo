import type { Express, Request, Response } from "express";
import { TILL_PIN_LENGTH } from "../capabilities/actions/setTillPin";
import { signSessionToken } from "../shared/jwt";
import { verifyPassword } from "../shared/password";
import { runInTenantContext } from "../shared/tenantContext";
import { getPosDevice, requirePosDevice } from "./requirePosDevice";

/** A person signed in on a till lasts one shift: the same 12 hours as every other session. */
export const TILL_SESSION_TTL_SECONDS = 12 * 60 * 60;

/** Five wrong PINs on a till lock it for a minute. */
const MAX_WRONG_PINS = 5;
const LOCK_SECONDS = 60;

/** What the till session token says. Sales sent with it are stamped with this person and till. */
export interface TillSessionPayload {
  kind: "till_session";
  deviceId: string;
  tenantId: string;
  storeId: string;
  userId: string;
  membershipId: string;
}

// Counted per till, on the server, so clearing the app or reinstalling it can't reset the count.
// Kept in this server's memory (fine for one API server; a restart also clears a lock).
const attempts = new Map<string, { wrong: number; lockedUntil: number }>();

function lockedSeconds(deviceId: string): number {
  const entry = attempts.get(deviceId);
  if (!entry || entry.lockedUntil <= Date.now()) return 0;
  return Math.ceil((entry.lockedUntil - Date.now()) / 1000);
}

function recordWrong(deviceId: string): number {
  const entry = attempts.get(deviceId) ?? { wrong: 0, lockedUntil: 0 };
  // A lock that has run out starts the count again.
  if (entry.lockedUntil > 0 && entry.lockedUntil <= Date.now()) {
    entry.wrong = 0;
    entry.lockedUntil = 0;
  }
  entry.wrong += 1;
  if (entry.wrong >= MAX_WRONG_PINS) entry.lockedUntil = Date.now() + LOCK_SECONDS * 1000;
  attempts.set(deviceId, entry);
  return MAX_WRONG_PINS - entry.wrong;
}

function tooManyTries(res: Response, seconds: number): void {
  res.set("Retry-After", String(seconds));
  res.status(429).json({
    error: `Too many wrong tries. Wait ${seconds} seconds and try again.`,
    retryAfterSeconds: seconds,
  });
}

/**
 * POST /pos/sign-in  { pin }
 * The paired till's device token says which store this is; the PIN says who is selling. For now
 * the only PIN is the owner's (set in Admin), so it is checked against the owner of the till's
 * business. Returns the person's name, a till-session token for the sales requests that follow,
 * and the prefix this till's receipt numbers start with.
 */
async function signIn(req: Request, res: Response): Promise<void> {
  res.set("Cache-Control", "no-store");
  const device = getPosDevice(req);

  const wait = lockedSeconds(device.deviceId);
  if (wait > 0) {
    tooManyTries(res, wait);
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const pin = typeof body.pin === "string" ? body.pin.trim() : "";
  if (!new RegExp(`^\\d{${TILL_PIN_LENGTH}}$`).test(pin)) {
    res.status(400).json({ error: `Enter your ${TILL_PIN_LENGTH}-digit PIN.` });
    return;
  }

  // The tenant is already known from the device token; the owner's own id isn't needed to read
  // the membership row (its policy only looks at the tenant).
  const owner = await runInTenantContext(
    { tenantId: device.tenantId, userId: device.deviceId },
    (tx) =>
      tx.tenant_memberships.findFirst({
        where: {
          tenant_id: device.tenantId,
          status: "active",
          user_id: { not: null },
          roles: { is_owner_role: true },
        },
        select: { id: true, user_id: true, pin_hash: true },
      }),
  );

  if (!owner || owner.user_id === null || owner.pin_hash === null) {
    res.status(409).json({
      error: "No PIN has been set yet. Ask the owner to set the till PIN in Admin.",
    });
    return;
  }

  if (!(await verifyPassword(pin, owner.pin_hash))) {
    const left = recordWrong(device.deviceId);
    if (left <= 0) {
      tooManyTries(res, LOCK_SECONDS);
      return;
    }
    res.status(403).json({ error: `Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left.` });
    return;
  }
  attempts.delete(device.deviceId);

  const { name, receiptPrefix } = await runInTenantContext(
    { tenantId: device.tenantId, userId: owner.user_id },
    async (tx) => {
      const user = await tx.users.findFirst({
        where: { id: owner.user_id as string },
        select: { first_name: true, last_name: true },
      });
      const till = await tx.pos_devices.findFirst({
        where: { id: device.deviceId, tenant_id: device.tenantId },
        select: { receipt_prefix: true },
      });
      return {
        name: user ? [user.first_name, user.last_name].filter(Boolean).join(" ") : "Owner",
        receiptPrefix: till?.receipt_prefix ?? null,
      };
    },
  );

  const payload: TillSessionPayload = {
    kind: "till_session",
    deviceId: device.deviceId,
    tenantId: device.tenantId,
    storeId: device.storeId,
    userId: owner.user_id,
    membershipId: owner.id,
  };
  res.status(200).json({
    sessionToken: signSessionToken(payload),
    expiresIn: TILL_SESSION_TTL_SECONDS,
    staff: { id: owner.id, name, role: "Owner" },
    receiptPrefix,
  });
}

/** The route a paired till uses to sign a person in with their PIN. */
export function registerTillSignIn(app: Express): void {
  app.post("/pos/sign-in", requirePosDevice, async (req, res) => {
    try {
      await signIn(req, res);
    } catch (error) {
      console.error("[pos] sign-in failed:", error);
      if (!res.headersSent) {
        res.status(503).json({ error: "Temporary problem, please try again." });
      }
    }
  });
}
