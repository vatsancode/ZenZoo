import type { Express, Request, Response } from "express";
import { TILL_PIN_LENGTH } from "../capabilities/actions/setTillPin";
import { signSessionToken } from "../shared/jwt";
import { verifyPassword } from "../shared/password";
import { runInTenantContext } from "../shared/tenantContext";
import { getPosDevice, requireOrderingDevice, type PosDeviceContext } from "./requirePosDevice";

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

/** One try at a PIN, already counted: `left` is how many remain if this one is wrong. */
type Try = { allowed: true; left: number } | { allowed: false; waitSeconds: number };

/**
 * Counts a try BEFORE the PIN is checked, in one UPDATE, so many tries sent at once can't all slip
 * in ahead of the count. Kept on the till's own row: clearing the app, reinstalling it or restarting
 * this server doesn't reset it. A lock that has run out starts the count again.
 */
async function countTry(device: PosDeviceContext): Promise<Try> {
  return runInTenantContext({ tenantId: device.tenantId, userId: device.deviceId }, async (tx) => {
    const counted = await tx.$queryRaw<{ tries: number }[]>`
      UPDATE pos_devices
         SET pin_wrong_tries = CASE WHEN pin_locked_until IS NULL THEN pin_wrong_tries ELSE 0 END + 1,
             pin_locked_until = CASE
               WHEN pin_locked_until IS NULL AND pin_wrong_tries + 1 >= ${MAX_WRONG_PINS}
               THEN now() + make_interval(secs => ${LOCK_SECONDS})
             END
       WHERE id = ${device.deviceId}::uuid AND tenant_id = ${device.tenantId}::uuid
         AND (pin_locked_until IS NULL OR pin_locked_until <= now())
      RETURNING pin_wrong_tries AS tries
    `;
    if (counted[0]) return { allowed: true, left: MAX_WRONG_PINS - Number(counted[0].tries) };
    const locked = await tx.$queryRaw<{ seconds: number }[]>`
      SELECT GREATEST(CEIL(EXTRACT(EPOCH FROM pin_locked_until - now())), 1)::int AS seconds
        FROM pos_devices
       WHERE id = ${device.deviceId}::uuid AND tenant_id = ${device.tenantId}::uuid
    `;
    return { allowed: false, waitSeconds: locked[0]?.seconds ?? LOCK_SECONDS };
  });
}

async function forgetTries(device: PosDeviceContext): Promise<void> {
  await runInTenantContext({ tenantId: device.tenantId, userId: device.deviceId }, (tx) =>
    tx.pos_devices.updateMany({
      where: { id: device.deviceId, tenant_id: device.tenantId },
      data: { pin_wrong_tries: 0, pin_locked_until: null },
    }),
  );
}

/** The one person who can sign in on a till for now: the owner of the till's business. */
function findOwner(device: PosDeviceContext) {
  // The tenant is already known from the device token; the owner's own id isn't needed to read
  // the membership row (its policy only looks at the tenant).
  return runInTenantContext({ tenantId: device.tenantId, userId: device.deviceId }, (tx) =>
    tx.tenant_memberships.findFirst({
      where: {
        tenant_id: device.tenantId,
        status: "active",
        user_id: { not: null },
        roles: { is_owner_role: true },
      },
      select: { id: true, user_id: true, pin_hash: true, pin_set_at: true },
    }),
  );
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

  const body = (req.body ?? {}) as Record<string, unknown>;
  const pin = typeof body.pin === "string" ? body.pin.trim() : "";
  if (!new RegExp(`^\\d{${TILL_PIN_LENGTH}}$`).test(pin)) {
    res.status(400).json({ error: `Enter your ${TILL_PIN_LENGTH}-digit PIN.` });
    return;
  }

  const owner = await findOwner(device);
  if (!owner || owner.user_id === null || owner.pin_hash === null) {
    res.status(409).json({
      error: "No PIN has been set yet. Ask the owner to set the till PIN in Admin.",
    });
    return;
  }

  const attempt = await countTry(device);
  if (!attempt.allowed) {
    tooManyTries(res, attempt.waitSeconds);
    return;
  }
  if (!(await verifyPassword(pin, owner.pin_hash))) {
    if (attempt.left <= 0) {
      tooManyTries(res, LOCK_SECONDS);
      return;
    }
    res
      .status(403)
      .json({ error: `Wrong PIN. ${attempt.left} ${attempt.left === 1 ? "try" : "tries"} left.` });
    return;
  }
  await forgetTries(device);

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
    // Kept with the till's own copy of the PIN check, so it can tell when the PIN has changed.
    pinSetAt: owner.pin_set_at?.toISOString() ?? null,
  });
}

/**
 * GET /pos/till-pin
 * When the PIN was last set, and nothing else. Needs only the till's pairing, so a till can drop its
 * saved copy of an old PIN without anyone signing in.
 */
async function pinStatus(req: Request, res: Response): Promise<void> {
  res.set("Cache-Control", "no-store");
  const owner = await findOwner(getPosDevice(req));
  res.status(200).json({ pinSetAt: owner?.pin_set_at?.toISOString() ?? null });
}

/** A failure (the database being down, say) answers 503 instead of escaping to Express 4. */
function safe(handler: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      await handler(req, res);
    } catch (error) {
      console.error("[pos] sign-in failed:", error);
      if (!res.headersSent) {
        res.status(503).json({ error: "Temporary problem, please try again." });
      }
    }
  };
}

/** The routes a paired till uses to sign a person in with their PIN. */
export function registerTillSignIn(app: Express): void {
  app.post("/pos/sign-in", requireOrderingDevice, safe(signIn));
  app.get("/pos/till-pin", requireOrderingDevice, safe(pinStatus));
}
