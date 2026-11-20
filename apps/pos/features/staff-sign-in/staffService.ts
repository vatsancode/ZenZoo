import { ApiError, NetworkError, apiPost } from "../../services/api/client";
import { setTillSession, type SignedInStaff } from "../../services/api/tillSession";

export type StaffMember = SignedInStaff;

export const PIN_LENGTH = 4;

export type PinResult =
  | { ok: true; staff: StaffMember }
  | {
      ok: false;
      error: string;
      /** Set when the server has locked this till for a moment: seconds until it may try again. */
      lockedSeconds?: number;
    };

interface SignInResponse {
  sessionToken: string;
  expiresIn: number;
  staff: StaffMember;
}

/**
 * Signs a person in with their PIN alone. The server checks the PIN, counts wrong tries for this
 * till (5 wrong tries lock it for 60 seconds) and returns who the PIN belongs to.
 */
export async function signInWithPin(pin: string): Promise<PinResult> {
  try {
    const result = await apiPost<SignInResponse>("/pos/sign-in", { pin });
    setTillSession({
      token: result.sessionToken,
      expiresAt: new Date(Date.now() + result.expiresIn * 1000).toISOString(),
      staff: result.staff,
    });
    return { ok: true, staff: result.staff };
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        ok: false,
        error: error.message,
        lockedSeconds: error.status === 429 ? (error.retryAfterSeconds ?? 60) : undefined,
      };
    }
    if (error instanceof NetworkError) return { ok: false, error: error.message };
    return { ok: false, error: "Couldn't sign in. Please try again." };
  }
}
