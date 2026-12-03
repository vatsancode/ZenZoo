import {
  clearPaymentMethods,
  paymentMethodsGeneration,
  replacePaymentMethods,
  type PulledPaymentMethods,
} from "../payments/paymentMethodRepo";
import { apiGet, ApiError, NetworkError, onPairingEnded } from "../api/client";
import { getTillSession } from "../api/tillSession";

/**
 * Keeps the till's payment methods in step with the server by fetching the whole (short) list. The
 * payment screen never waits for this, it reads the saved copy. Runs one at a time and on its own
 * timer. Returns false when it could not finish (offline, signed out, server busy).
 */
let running = false;

export async function syncPaymentMethods(): Promise<boolean> {
  if (running) return false;
  const session = getTillSession();
  if (!session) return false;
  running = true;
  try {
    const generation = paymentMethodsGeneration();
    const pulled = await apiGet<PulledPaymentMethods>("/pos/sync/payment-methods", {
      "X-Till-Session": session.token,
    });
    return await replacePaymentMethods(pulled, generation);
  } catch (error) {
    if (!(error instanceof NetworkError || error instanceof ApiError)) {
      console.error("[sync] payment method sync failed:", error);
    }
    return false;
  } finally {
    running = false;
  }
}

// A till that has been switched off keeps no payment setup.
onPairingEnded(() => {
  clearPaymentMethods().catch((error) => {
    console.error("[sync] could not clear the payment methods saved on this till:", error);
  });
});

const REFRESH_EVERY_MS = 60_000;
let timer: ReturnType<typeof setInterval> | null = null;

/** Syncs now and every minute. Safe to call again: it restarts the timer. */
export function startPaymentMethodSync(): void {
  void syncPaymentMethods();
  if (timer) clearInterval(timer);
  timer = setInterval(() => void syncPaymentMethods(), REFRESH_EVERY_MS);
}
