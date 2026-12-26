/**
 * What a paired till keeps on the device: its two tokens, the little it knows about itself, and
 * the random key it makes while pairing. Kept in secure storage (secureStorage.ts). Nothing outside
 * services/api should read or write this directly.
 */

import * as Crypto from "expo-crypto";
import { readSecret, removeSecret, writeSecret } from "./secureStorage";

export type TabletType = "till" | "kitchen" | "table";

export interface PairedTill {
  deviceId: string;
  tillName: string;
  storeId: string;
  storeName: string;
  /** What Admin added this tablet as. Tablets paired before there was a choice are tills. */
  type?: TabletType;
}

/** A kitchen screen: no PIN, and nothing but kitchen orders. */
export const isKitchen = (tablet: PairedTill) => tablet.type === "kitchen";

/** Takes orders at the tables and sends the bills to a till: it never sells (docs/table-orders.md). */
export const isTable = (tablet: PairedTill) => tablet.type === "table";

/** Sells and takes payments. */
export const isTill = (tablet: PairedTill) => !isKitchen(tablet) && !isTable(tablet);

export interface DeviceSession {
  till: PairedTill;
  accessToken: string;
  /** ISO time the access token stops working. */
  accessExpiresAt: string;
  refreshToken: string;
}

const SESSION_KEY = "zenzoo.pos.session";
const PAIRING_KEY = "zenzoo.pos.pairingKey";

let cached: DeviceSession | null = null;
let loaded = false;

export async function loadSession(): Promise<DeviceSession | null> {
  if (!loaded) {
    const raw = await readSecret(SESSION_KEY);
    // A session saved while this was reading is newer than what was read.
    if (loaded) return cached;
    try {
      cached = raw ? (JSON.parse(raw) as DeviceSession) : null;
    } catch {
      cached = null;
    }
    loaded = true;
  }
  return cached;
}

const SAVE_TRIES = 3;
const SAVE_RETRY_MS = 200;

/**
 * Saves new tokens on the tablet, and only then lets them be used. In the other order, a crash
 * between the two leaves the till with old tokens after its new ones were used, which the server
 * takes for theft: it switches the till off. If saving keeps failing this throws, and the till
 * carries on with the tokens it had.
 */
export async function saveSession(session: DeviceSession): Promise<void> {
  const value = JSON.stringify(session);
  for (let attempt = 1; ; attempt += 1) {
    try {
      await writeSecret(SESSION_KEY, value);
      break;
    } catch (error) {
      if (attempt === SAVE_TRIES) throw error;
      await new Promise((resolve) => setTimeout(resolve, SAVE_RETRY_MS));
    }
  }
  cached = session;
  loaded = true;
}

export async function clearSession(): Promise<void> {
  cached = null;
  loaded = true;
  await removeSecret(SESSION_KEY);
}

export async function getPairedTill(): Promise<PairedTill | null> {
  return (await loadSession())?.till ?? null;
}

/**
 * The random key sent with the pairing code. It is kept until pairing succeeds, so if the answer
 * is lost and the person taps "Pair" again, the server sees the same key and knows it is the same
 * till retrying - not a stranger who saw the code.
 */
export async function getPairingKey(): Promise<string> {
  const existing = await readSecret(PAIRING_KEY);
  if (existing) return existing;
  const bytes = Crypto.getRandomBytes(32);
  const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  await writeSecret(PAIRING_KEY, key);
  return key;
}

export async function forgetPairingKey(): Promise<void> {
  await removeSecret(PAIRING_KEY);
}
