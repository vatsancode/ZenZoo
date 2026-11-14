// UI-stage mock. Replaced by the real pairing endpoint (code -> device token)
// once the admin side can generate pairing codes.

export interface PairedTill {
  storeName: string;
  tillName: string;
  receiptPrefix: string;
}

export const PAIRING_CODE_LENGTH = 8;

export type PairResult = { ok: true; till: PairedTill } | { ok: false; error: string };

export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, PAIRING_CODE_LENGTH);
}

export async function pairTill(code: string): Promise<PairResult> {
  await new Promise((resolve) => setTimeout(resolve, 900));

  if (code === "00000000") {
    return { ok: false, error: "This code has expired or was already used. Ask admin for a new one." };
  }

  return {
    ok: true,
    till: { storeName: "ZenZoo Cafe - Main Street", tillName: "Counter 1", receiptPrefix: "T1" },
  };
}
