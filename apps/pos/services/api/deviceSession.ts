/**
 * What a paired till keeps on the device: its two tokens, the little it knows about itself, and
 * the random key it makes while pairing. Tokens go in the platform's secure storage (Keychain /
 * Keystore); on the web, which has none, they fall back to localStorage so the browser preview
 * still works. Nothing outside services/api should read or write this directly.
 */

import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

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

async function read(key: string): Promise<string | null> {
  try {
    if (Platform.OS === "web") return localStorage.getItem(key);
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function write(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function remove(key: string): Promise<void> {
  try {
    if (Platform.OS === "web") localStorage.removeItem(key);
    else await SecureStore.deleteItemAsync(key);
  } catch {
    // Nothing left to remove.
  }
}

let cached: DeviceSession | null = null;
let loaded = false;

export async function loadSession(): Promise<DeviceSession | null> {
  if (!loaded) {
    const raw = await read(SESSION_KEY);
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
  await write(SESSION_KEY, JSON.stringify(session));
}

export async function clearSession(): Promise<void> {
  cached = null;
  loaded = true;
  await remove(SESSION_KEY);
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
  const existing = await read(PAIRING_KEY);
  if (existing) return existing;
  const bytes = Crypto.getRandomBytes(32);
  const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  await write(PAIRING_KEY, key);
  return key;
}

export async function forgetPairingKey(): Promise<void> {
  await remove(PAIRING_KEY);
}
