import { apiFetch } from "../../lib/apiFetch";
import { redirectToSignInIfUnauthorized } from "../../lib/auth";
import { NAME_MAX, cleanName } from "../../lib/text";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export type PosDeviceStatus = "pending" | "active" | "revoked";

/** What a tablet is for: selling, taking orders at the tables, or showing the kitchen its orders. */
export type PosDeviceType = "till" | "table" | "kitchen";

export const POS_DEVICE_TYPES: { value: PosDeviceType; label: string }[] = [
  { value: "till", label: "Till" },
  { value: "table", label: "Table orders" },
  { value: "kitchen", label: "Kitchen screen" },
];

export interface PosDevice {
  id: string;
  name: string;
  type: PosDeviceType;
  storeId: string;
  storeName: string;
  status: PosDeviceStatus;
  /** Only while pending: when the pairing code stops working. */
  codeExpiresAt: string | null;
  pairedAt: string | null;
  lastSeenAt: string | null;
}

/** What "Add device", "New code" and "Pair again" hand back: the code is shown once and never again. */
export interface PairingCode {
  device: PosDevice;
  code: string;
  expiresAt: string;
}

/** A problem the person can fix, worded to be shown as it is. */
export class PosDeviceInputError extends Error {}

/** Mirrors the server's code lifetime; the real expiry always comes back from the server. */
export const PAIRING_CODE_TTL_MINUTES = 15;

interface PosDeviceResponse {
  id: string;
  storeId: string;
  storeName: string;
  name: string;
  type: PosDeviceType;
  status: string;
  codeExpiresAt: string | null;
  pairedAt: string | null;
  lastSeenAt: string | null;
}

interface IssuedCodeResponse {
  id: string;
  name: string;
  pairingCode: string;
  codeExpiresAt: string;
}

async function parseError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? "Something went wrong.";
  } catch {
    return "Something went wrong.";
  }
}

/** Sends a change and returns the server's answer, or throws a PosDeviceInputError with its sentence. */
async function send<T>(path: string, method: "POST" | "PUT", body?: unknown): Promise<T> {
  const response = await apiFetch(`${API_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new PosDeviceInputError(await parseError(response));
  }
  return (await response.json()) as T;
}

/** A pending device whose code has run out reads as "expired" - it needs a new code. */
export function codeExpired(device: PosDevice): boolean {
  return (
    device.status === "pending" &&
    device.codeExpiresAt !== null &&
    new Date(device.codeExpiresAt).getTime() <= Date.now()
  );
}

function checkName(raw: string): string {
  const name = cleanName(raw);
  if (!name) throw new PosDeviceInputError("Enter a name for the device.");
  if (name.length > NAME_MAX)
    throw new PosDeviceInputError(`Keep the name to ${NAME_MAX} characters.`);
  return name;
}

/** Every device in the stores you can reach, switched-off ones included, newest first. */
export async function listPosDevices(): Promise<PosDevice[]> {
  const response = await apiFetch(`${API_URL}/pos-devices?includeRevoked=true`, {
    credentials: "include",
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new Error("Couldn't load POS devices.");
  }
  const rows = (await response.json()) as PosDeviceResponse[];
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    type: row.type,
    storeId: row.storeId,
    storeName: row.storeName,
    status: row.status as PosDeviceStatus,
    codeExpiresAt: row.codeExpiresAt,
    pairedAt: row.pairedAt,
    lastSeenAt: row.lastSeenAt,
  }));
}

/** Adds a device to a store and returns its one-time pairing code. */
export async function createPosDevice(input: {
  storeId: string;
  storeName: string;
  name: string;
  type: PosDeviceType;
}): Promise<PairingCode> {
  if (!input.storeId) throw new PosDeviceInputError("Choose a store.");
  const name = checkName(input.name);
  const issued = await send<IssuedCodeResponse & { storeId: string }>("/pos-devices", "POST", {
    storeId: input.storeId,
    name,
    type: input.type,
  });
  return {
    device: {
      id: issued.id,
      name: issued.name,
      type: input.type,
      storeId: input.storeId,
      storeName: input.storeName,
      status: "pending",
      codeExpiresAt: issued.codeExpiresAt,
      pairedAt: null,
      lastSeenAt: null,
    },
    code: issued.pairingCode,
    expiresAt: issued.codeExpiresAt,
  };
}

/** Returns the saved name. */
export async function renamePosDevice(device: PosDevice, rawName: string): Promise<string> {
  const name = checkName(rawName);
  const saved = await send<{ name: string }>(`/pos-devices/${device.id}`, "PUT", { name });
  return saved.name;
}

/** A fresh code for a device that is still waiting to be paired. */
export async function regeneratePairingCode(device: PosDevice): Promise<PairingCode> {
  const issued = await send<IssuedCodeResponse>(`/pos-devices/${device.id}/code`, "POST");
  return {
    device: { ...device, codeExpiresAt: issued.codeExpiresAt },
    code: issued.pairingCode,
    expiresAt: issued.codeExpiresAt,
  };
}

/** Brings a switched-off device back as the same device, with a fresh one-time code. */
export async function rePairPosDevice(device: PosDevice): Promise<PairingCode> {
  const issued = await send<IssuedCodeResponse>(`/pos-devices/${device.id}/re-pair`, "POST");
  return {
    device: {
      ...device,
      status: "pending",
      codeExpiresAt: issued.codeExpiresAt,
      pairedAt: null,
      lastSeenAt: null,
    },
    code: issued.pairingCode,
    expiresAt: issued.codeExpiresAt,
  };
}

/** Switches a device off for good. To use the tablet again, use "Pair again". */
export async function revokePosDevice(device: PosDevice): Promise<void> {
  await send(`/pos-devices/${device.id}/revoke`, "POST");
}
