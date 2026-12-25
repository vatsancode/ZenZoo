import { pbkdf2 } from "@noble/hashes/pbkdf2";
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils";
import * as Crypto from "expo-crypto";
import { readSecret, removeSecret, writeSecret } from "./secureStorage";
import type { SignedInStaff } from "./tillSession";

/**
 * The till's own copy of the PIN check, so a person can sign in with no connection
 * (docs/pos-step-f-logic.md). The PIN itself is never saved, only a salted, slow hash of it. Someone
 * who got this copy out of secure storage could still guess a 4-digit PIN, so the wrong-PIN lock and
 * secure storage are what protect it; the slow hash only helps.
 */
const COPY_KEY = "zenzoo.pos.offlinePin";
const TRIES_KEY = "zenzoo.pos.offlinePinTries";

/** The hash is worked out in short steps, so the screen stays alive while it runs. */
const STEP_ITERATIONS = 500;
/** Kept with each copy, so changing it here doesn't break the copies already on tablets. */
const STEPS = 20;

export const TRIES_PER_LOCK = 5;
/** The first lock, the second, and every one after that. */
const LOCK_SECONDS = [60, 5 * 60, 15 * 60];

interface PinCopy {
  deviceId: string;
  salt: string;
  steps: number;
  hash: string;
  /** When the server says this PIN was set; null when it didn't say. */
  pinSetAt: string | null;
  staff: SignedInStaff;
}

interface Tries {
  wrong: number;
  lockedUntil: number;
}

export type OfflineCheck =
  | { result: "right"; staff: SignedInStaff }
  | { result: "wrong"; left: number }
  | { result: "locked"; seconds: number }
  /** Nobody has signed in online on this till since it was paired or its PIN changed. */
  | { result: "no_copy" };

function parse<T>(text: string | null): T | null {
  try {
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

const readCopy = async () => parse<PinCopy>(await readSecret(COPY_KEY));

async function slowHash(pin: string, salt: string, steps: number): Promise<string> {
  const saltBytes = hexToBytes(salt);
  let key = utf8ToBytes(pin);
  for (let step = 0; step < steps; step += 1) {
    key = pbkdf2(sha256, key, saltBytes, { c: STEP_ITERATIONS, dkLen: 32 });
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return bytesToHex(key);
}

// Goes up when the copy is thrown away, so one still being worked out is not saved afterwards.
let generation = 0;

/** After the server accepted a PIN: the tablet's copy now matches it, and wrong tries are forgotten. */
export async function saveOfflinePin(input: {
  pin: string;
  deviceId: string;
  pinSetAt: string | null;
  staff: SignedInStaff;
}): Promise<void> {
  const { pin, deviceId, pinSetAt, staff } = input;
  const started = generation;
  await removeSecret(TRIES_KEY);
  const existing = await readCopy();
  const samePin =
    existing !== null &&
    existing.deviceId === deviceId &&
    pinSetAt !== null &&
    existing.pinSetAt === pinSetAt;
  const salt = samePin ? existing.salt : bytesToHex(Crypto.getRandomBytes(16));
  const steps = samePin ? existing.steps : STEPS;
  const hash = samePin ? existing.hash : await slowHash(pin, salt, steps);
  if (started !== generation) return;
  const copy: PinCopy = { deviceId, salt, steps, hash, pinSetAt, staff };
  await writeSecret(COPY_KEY, JSON.stringify(copy));
}

/** The till was paired again or switched off. */
export async function forgetOfflinePin(): Promise<void> {
  generation += 1;
  await removeSecret(COPY_KEY);
  await removeSecret(TRIES_KEY);
}

/** When the PIN in the saved copy was set, or undefined when there is no copy. */
export async function savedPinSetAt(): Promise<string | null | undefined> {
  return (await readCopy())?.pinSetAt;
}

/** The PIN has changed on the server: drops the copy of the old one, never a newer copy. */
export async function forgetPinSetAt(pinSetAt: string | null): Promise<void> {
  if ((await savedPinSetAt()) === pinSetAt) await removeSecret(COPY_KEY);
}

const lockSeconds = (wrong: number) =>
  LOCK_SECONDS[Math.min(Math.floor(wrong / TRIES_PER_LOCK), LOCK_SECONDS.length) - 1] ?? 0;

/** Checks a PIN against the tablet's copy. Wrong tries are kept, so restarting the app resets nothing. */
export async function checkOfflinePin(pin: string, deviceId: string): Promise<OfflineCheck> {
  const copy = await readCopy();
  if (!copy || copy.deviceId !== deviceId) return { result: "no_copy" };

  const tries = parse<Tries>(await readSecret(TRIES_KEY)) ?? { wrong: 0, lockedUntil: 0 };
  const now = Date.now();
  if (tries.lockedUntil > now) {
    // Never longer than the lock itself: a clock set back must not lock the till for days.
    const seconds = Math.min(Math.ceil((tries.lockedUntil - now) / 1000), lockSeconds(tries.wrong));
    await writeSecret(
      TRIES_KEY,
      JSON.stringify({ wrong: tries.wrong, lockedUntil: now + seconds * 1000 }),
    );
    return { result: "locked", seconds };
  }

  // Counted before the check, so closing the app halfway doesn't save a try.
  const wrong = tries.wrong + 1;
  const left = TRIES_PER_LOCK - (wrong % TRIES_PER_LOCK || TRIES_PER_LOCK);
  const seconds = left === 0 ? lockSeconds(wrong) : 0;
  await writeSecret(
    TRIES_KEY,
    JSON.stringify({ wrong, lockedUntil: seconds > 0 ? now + seconds * 1000 : 0 }),
  );

  if ((await slowHash(pin, copy.salt, copy.steps)) === copy.hash) {
    await removeSecret(TRIES_KEY);
    return { result: "right", staff: copy.staff };
  }
  return seconds > 0 ? { result: "locked", seconds } : { result: "wrong", left };
}
