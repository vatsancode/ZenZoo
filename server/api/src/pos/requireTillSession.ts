import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { CapabilityActor } from "@zenzoo/types";
import { verifySessionToken } from "../shared/jwt";
import { runInTenantContext } from "../shared/tenantContext";
import { getPosDevice, requireOrderingDevice, requirePosDevice } from "./requirePosDevice";
import type { TillSessionPayload } from "./tillSignIn";

/** The header a till sends its PIN-session token in, next to the device's Bearer token. */
export const TILL_SESSION_HEADER = "x-till-session";

/** Who is selling on this till: the signed-in person, as an actor the shared capabilities accept. */
export function getTillActor(req: Request): CapabilityActor {
  const actor = (req as Request & { tillActor?: CapabilityActor }).tillActor;
  if (!actor) throw new Error("No till session on request - requireTillSession has not run yet");
  return actor;
}

/**
 * Needs both halves: the paired till (device token) and a person signed in on it (PIN session). The
 * session must belong to this same till, and the person must still be active - the token stays
 * valid for 12 hours, so an owner turning someone off has to take effect sooner than that.
 * 401 with `code: "SIGN_IN_REQUIRED"` means "ask for the PIN again", unlike a device 401.
 */
const requireSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const device = getPosDevice(req);
  const token = req.headers[TILL_SESSION_HEADER];
  const session = typeof token === "string" ? verifySessionToken<TillSessionPayload>(token) : null;

  if (
    !session ||
    session.kind !== "till_session" ||
    session.deviceId !== device.deviceId ||
    session.tenantId !== device.tenantId ||
    session.storeId !== device.storeId
  ) {
    res.status(401).json({ error: "Sign in with your PIN.", code: "SIGN_IN_REQUIRED" });
    return;
  }

  const actor: CapabilityActor = { userId: session.userId, tenantId: session.tenantId };
  try {
    const stillActive = await runInTenantContext(actor, (tx) =>
      tx.tenant_memberships.findFirst({
        where: { tenant_id: actor.tenantId, user_id: actor.userId, status: "active" },
        select: { id: true },
      }),
    );
    if (!stillActive) {
      res.status(401).json({ error: "Sign in with your PIN.", code: "SIGN_IN_REQUIRED" });
      return;
    }
  } catch (error) {
    console.error("[pos] till session check failed:", error);
    res.status(503).json({ error: "Temporary problem, please try again." });
    return;
  }

  (req as Request & { tillActor: CapabilityActor }).tillActor = actor;
  next();
};

export const requireTillSession: RequestHandler[] = [requirePosDevice, requireSession];
/** The same on a till or a table tablet. */
export const requireOrderingSession: RequestHandler[] = [requireOrderingDevice, requireSession];
