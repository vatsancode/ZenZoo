import { ApiError, NetworkError, apiPostPublic } from "../../services/api/client";
import {
  forgetPairingKey,
  getPairingKey,
  saveSession,
  type PairedTill,
} from "../../services/api/deviceSession";

export type { PairedTill };

export const PAIRING_CODE_LENGTH = 8;

export type PairResult = { ok: true; till: PairedTill } | { ok: false; error: string };

export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, PAIRING_CODE_LENGTH);
}

interface PairResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  device: { id: string; name: string };
  store: { id: string; name: string };
}

/** Swaps the code from admin for this till's sign-in keys, and remembers them on the device. */
export async function pairTill(code: string): Promise<PairResult> {
  try {
    const deviceKey = await getPairingKey();
    const result = await apiPostPublic<PairResponse>("/pos/pair", { code, deviceKey });
    const till: PairedTill = {
      deviceId: result.device.id,
      tillName: result.device.name,
      storeId: result.store.id,
      storeName: result.store.name,
    };
    await saveSession({
      till,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      accessExpiresAt: new Date(Date.now() + result.expiresIn * 1000).toISOString(),
    });
    await forgetPairingKey();
    return { ok: true, till };
  } catch (error) {
    if (error instanceof NetworkError || error instanceof ApiError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Couldn't pair this till. Please try again." };
  }
}
