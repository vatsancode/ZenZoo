import type { NextFunction, Request, RequestHandler, Response } from "express";
import { prisma } from "../shared/prisma";
import { hashPosToken } from "./tokens";

/**
 * What a paired tablet is for. A kitchen screen reaches only the kitchen routes; a table tablet takes
 * orders and sends its bills to a till, but never sells (docs/table-orders.md).
 */
export type PosDeviceType = "till" | "kitchen" | "table";

/** Who a paired tablet is: set on the request by the checks below. */
export interface PosDeviceContext {
  deviceId: string;
  tenantId: string;
  storeId: string;
  deviceType: PosDeviceType;
}

export function getPosDevice(req: Request): PosDeviceContext {
  const device = (req as Request & { posDevice?: PosDeviceContext }).posDevice;
  if (!device) {
    throw new Error("No paired device on request - requirePosDevice has not run yet");
  }
  return device;
}

const WRONG_DEVICE: Record<PosDeviceType, string> = {
  till: "This tablet is set up as a till, so it can't do that.",
  kitchen: "This tablet is set up as a kitchen screen, so it can't do that.",
  table: "This tablet is set up for table orders, so it can't do that.",
};

/**
 * Checks the Bearer access token a paired tablet sends and sets req.posDevice. A 401 means "refresh
 * or pair again": the token is unknown, expired or revoked, or the device or its store has been
 * switched off. A 403 with `code: "WRONG_DEVICE"` means it is paired, but as another kind. Like find_agent_actor, the lookup is a database function because the till has no
 * tenant yet for row-level security to match.
 */
async function checkDevice(
  allowed: readonly PosDeviceType[],
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) {
    res.status(401).json({ error: "This till needs to be paired." });
    return;
  }

  let rows: {
    device_id: string;
    tenant_id: string;
    store_id: string;
    device_type: PosDeviceType;
  }[];
  try {
    rows = await prisma.$queryRaw`
      SELECT device_id, tenant_id, store_id, device_type
        FROM find_pos_device(${hashPosToken(token)}::varchar)
    `;
  } catch (error) {
    console.error("[pos] device lookup failed:", error);
    res.status(503).json({ error: "Temporary problem, please try again." });
    return;
  }

  const row = rows[0];
  if (!row) {
    res.status(401).json({ error: "This till needs to be paired." });
    return;
  }
  if (!allowed.includes(row.device_type)) {
    res.status(403).json({ error: WRONG_DEVICE[row.device_type], code: "WRONG_DEVICE" });
    return;
  }
  (req as Request & { posDevice: PosDeviceContext }).posDevice = {
    deviceId: row.device_id,
    tenantId: row.tenant_id,
    storeId: row.store_id,
    deviceType: row.device_type,
  };
  next();
}

/** A paired till. Everything that sells, or reads customers and payment methods, is behind this one. */
export const requirePosDevice: RequestHandler = (req, res, next) =>
  checkDevice(["till"], req, res, next);

/** A paired kitchen screen. */
export const requireKitchenDevice: RequestHandler = (req, res, next) =>
  checkDevice(["kitchen"], req, res, next);

/** A paired table tablet. */
export const requireTableDevice: RequestHandler = (req, res, next) =>
  checkDevice(["table"], req, res, next);

/** A till or a table tablet: what taking an order needs, and nothing about money or customers. */
export const requireOrderingDevice: RequestHandler = (req, res, next) =>
  checkDevice(["till", "table"], req, res, next);

/** Any of them. */
export const requireAnyPosDevice: RequestHandler = (req, res, next) =>
  checkDevice(["till", "kitchen", "table"], req, res, next);
