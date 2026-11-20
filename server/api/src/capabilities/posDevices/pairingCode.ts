import { createHash, randomInt } from "node:crypto";

/** How many characters a pairing code has. The POS pairing screen asks for the same number. */
export const PAIRING_CODE_LENGTH = 8;

/** How long a new code works for before the device has to be given a fresh one. */
export const PAIRING_CODE_TTL_MINUTES = 15;

// Letters and digits that can't be mistaken for each other when read off a screen (no I, O, 0, 1).
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A random one-time code to type on the tablet, e.g. "K7QM2XD9". 40 bits, so it can't be guessed. */
export function generatePairingCode(): string {
  let code = "";
  for (let i = 0; i < PAIRING_CODE_LENGTH; i += 1) {
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return code;
}

/**
 * The 64-character fingerprint stored in pos_devices.code_hash. Only this is ever saved. Typing is
 * forgiven the way the tablet forgives it (case, spaces, dashes), so creating a code and redeeming
 * one always agree.
 */
export function hashPairingCode(code: string): string {
  const normalised = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return createHash("sha256").update(normalised).digest("hex");
}
