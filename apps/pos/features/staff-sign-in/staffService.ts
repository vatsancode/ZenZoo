import { getPairedTill } from "../../services/api/deviceSession";
import { checkOfflinePin, savedPinSetAt } from "../../services/api/offlinePin";
import { signInOnServer } from "../../services/api/pinSignIn";
import { setOfflineSignIn, signOut, type SignedInStaff } from "../../services/api/tillSession";
import { offlineAllowed } from "../../services/connection/contact";
import { startSyncs } from "../../services/sync/startSyncs";

export type StaffMember = SignedInStaff;

export const PIN_LENGTH = 4;

export type PinResult =
  | { ok: true; staff: StaffMember }
  | {
      ok: false;
      error: string;
      /** Set when this till is locked for a moment: seconds until it may try again. */
      lockedSeconds?: number;
    };

const CONNECT_FIRST =
  "No internet. Connect once to sign in; after that your PIN works offline too.";
const OFFLINE_TOO_LONG =
  "This till has been offline for 3 days. Connect to the internet to keep selling.";

const locked = (seconds: number): PinResult => ({
  ok: false,
  error: "Too many wrong tries.",
  lockedSeconds: seconds,
});

/** The server can't be reached: the tablet checks its own copy, for up to 72 hours offline. */
async function signInOnTablet(pin: string): Promise<PinResult> {
  const till = await getPairedTill();
  if (!till) return { ok: false, error: "This till needs to be paired." };
  if ((await savedPinSetAt()) === undefined) return { ok: false, error: CONNECT_FIRST };
  if (!(await offlineAllowed())) return { ok: false, error: OFFLINE_TOO_LONG };
  const check = await checkOfflinePin(pin, till.deviceId);
  switch (check.result) {
    case "right":
      setOfflineSignIn(check.staff, pin);
      return { ok: true, staff: check.staff };
    case "wrong":
      return {
        ok: false,
        error: `Wrong PIN. ${check.left} ${check.left === 1 ? "try" : "tries"} left.`,
      };
    case "locked":
      return locked(check.seconds);
    case "no_copy":
      return { ok: false, error: CONNECT_FIRST };
  }
}

/**
 * Signs a person in with their PIN alone (docs/pos-step-f-logic.md). When the server answers, its
 * answer is final; the tablet's copy is tried only when there is no answer.
 */
export async function signInWithPin(pin: string): Promise<PinResult> {
  try {
    const answer = await signInOnServer(pin);
    if (answer.kind === "refused") return { ok: false, error: answer.error };
    if (answer.kind === "locked") return locked(answer.seconds);
    const result: PinResult =
      answer.kind === "ok" ? { ok: true, staff: answer.staff } : await signInOnTablet(pin);
    if (result.ok) startSyncs();
    return result;
  } catch (error) {
    console.error("[sign-in] failed:", error);
    return { ok: false, error: "Couldn't sign in. Please try again." };
  }
}

/** The PIN was changed and the open bills are done: the next sale needs the new PIN. */
export function signOutForNewPin(): void {
  signOut();
}
