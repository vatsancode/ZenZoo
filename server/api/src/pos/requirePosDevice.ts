import type { NextFunction, Request, Response } from "express";
import { prisma } from "../shared/prisma";
import { hashPosToken } from "./tokens";

/** Who a signed-in till is: set on the request by requirePosDevice. */
export interface PosDeviceContext {
  deviceId: string;
  tenantId: string;
  storeId: string;
}

export function getPosDevice(req: Request): PosDeviceContext {
  const device = (req as Request & { posDevice?: PosDeviceContext }).posDevice;
  if (!device) {
    throw new Error("No paired device on request - requirePosDevice has not run yet");
  }
  return device;
}

/**
 * Checks the Bearer access token a paired till sends and sets req.posDevice. A 401 means "refresh
 * or pair again": the token is unknown, expired or revoked, or the device or its store has been
 * switched off. Like find_agent_actor, the lookup is a database function because the till has no
 * tenant yet for row-level security to match.
 */
export async function requirePosDevice(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) {
    res.status(401).json({ error: "This till needs to be paired." });
    return;
  }

  let rows: { device_id: string; tenant_id: string; store_id: string }[];
  try {
    rows = await prisma.$queryRaw`
      SELECT device_id, tenant_id, store_id FROM find_pos_device(${hashPosToken(token)}::varchar)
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
  (req as Request & { posDevice: PosDeviceContext }).posDevice = {
    deviceId: row.device_id,
    tenantId: row.tenant_id,
    storeId: row.store_id,
  };
  next();
}
