/**
 * What a paired till keeps on the device: its two tokens, the little it knows about itself, and
 * the random key it makes while pairing. Kept in secure storage (secureStorage.ts). Nothing outside
 * services/api should read or write this directly.
 */

import * as Crypto from "expo-crypto";
import { readSecret, removeSecret, writeSecret } from "./secureStorage";

export interface PairedTill {
  deviceId: string;
  tillName: string;
  storeId: string;
  storeName: string;
}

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
    try {
      cached = raw ? (JSON.parse(raw) as DeviceSession) : null;
    } catch {
      cached = null;
    }
    loaded = true;
  }
  return cached;
}

/** Saved before the new tokens are used, so a crash can't leave the till holding dead ones. */
export async function saveSession(session: DeviceSession): Promise<void> {
  cached = session;
  loaded = true;
  await writeSecret(SESSION_KEY, JSON.stringify(session));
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
