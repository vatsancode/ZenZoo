import { ApiError, apiPost } from "./client";
import { getPairedTill } from "./deviceSession";
import { saveOfflinePin } from "./offlinePin";
import { setTillSession, type SignedInStaff } from "./tillSession";
import { saveReceiptPrefix } from "../local-db/receiptCounter";

/** Longer than this and the cashier is better served by the tablet's own copy. */
const WAIT_MS = 8_000;

interface SignInResponse {
  sessionToken: string;
  expiresIn: number;
  staff: SignedInStaff;
  /** What this till's receipt numbers start with. */
  receiptPrefix: string | null;
  pinSetAt?: string | null;
}

export type ServerSignIn =
  | { kind: "ok"; staff: SignedInStaff }
  /** The server's answer is final: the tablet's copy must not be tried. */
  | { kind: "refused"; error: string }
  | { kind: "locked"; seconds: number }
  /** No usable answer: no internet, too slow, or the server is in trouble. */
  | { kind: "unreachable" };

function tooSlow(): { promise: Promise<never>; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout>;
  const promise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("The server took too long.")), WAIT_MS);
  });
  return { promise, cancel: () => clearTimeout(timer) };
}

/** Asks the server to check a PIN. The server counts the wrong tries for this till. */
export async function signInOnServer(pin: string): Promise<ServerSignIn> {
  let answer: SignInResponse;
  // The wait covers renewing the till's own token too, which can happen inside the call.
  const limit = tooSlow();
  try {
    answer = await Promise.race([
      apiPost<SignInResponse>("/pos/sign-in", { pin }, { timeoutMs: WAIT_MS }),
      limit.promise,
    ]);
  } catch (error) {
    if (error instanceof ApiError && error.status < 500) {
      return error.status === 429
        ? { kind: "locked", seconds: error.retryAfterSeconds ?? 60 }
        : { kind: "refused", error: error.message };
    }
    // NetworkError, a 5xx, or an answer that wasn't ours (a Wi-Fi log-in page, say).
    return { kind: "unreachable" };
  } finally {
    limit.cancel();
  }

  // Saved before the till opens, so the first sale can already be numbered.
  if (answer.receiptPrefix) await saveReceiptPrefix(answer.receiptPrefix);
  setTillSession(
    {
      token: answer.sessionToken,
      expiresAt: new Date(Date.now() + answer.expiresIn * 1000).toISOString(),
      staff: answer.staff,
    },
    pin,
  );
  // Worked out behind the scenes: selling doesn't wait for it.
  const till = await getPairedTill();
  if (till) {
    saveOfflinePin({
      pin,
      deviceId: till.deviceId,
      pinSetAt: answer.pinSetAt ?? null,
      staff: answer.staff,
    }).catch((error) => console.error("[sign-in] could not save the offline sign-in:", error));
  }
  return { kind: "ok", staff: answer.staff };
}
