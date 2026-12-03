import {
  applyCustomerPage,
  clearCustomers,
  customersGeneration,
  getCustomerCursor,
  markCustomersPulled,
  type CustomerPage,
} from "../customers/customerRepo";
import { apiGet, ApiError, NetworkError, onPairingEnded } from "../api/client";
import { getTillSession } from "../api/tillSession";

/**
 * Keeps the till's customers in step with the server: pulls what changed, page by page, each page
 * saved with its bookmark. The payment screen never waits for this, it reads the local copy. Runs
 * one at a time and on its own timer, so a problem here never holds up the catalogue. Returns false
 * when it could not finish (offline, signed out, server busy).
 */
let running = false;

export async function syncCustomers(): Promise<boolean> {
  if (running) return false;
  const session = getTillSession();
  if (!session) return false;
  running = true;
  try {
    const headers = { "X-Till-Session": session.token };
    const generation = customersGeneration();
    let after = await getCustomerCursor();
    // Only the first request replays the last couple of minutes (to catch changes the server saved
    // late); the pages after it use the exact bookmark, so paging always ends.
    let replay = true;
    for (;;) {
      const page = await apiGet<CustomerPage>(
        `/pos/sync/customers?after=${encodeURIComponent(after)}${replay ? "&replay=1" : ""}`,
        headers,
      );
      replay = false;
      if (!(await applyCustomerPage(page, generation))) return false;
      after = page.next;
      if (!page.hasMore) break;
    }
    await markCustomersPulled();
    return true;
  } catch (error) {
    if (!(error instanceof NetworkError || error instanceof ApiError)) {
      console.error("[sync] customer sync failed:", error);
    }
    return false;
  } finally {
    running = false;
  }
}

// A till that has been switched off keeps no customer details.
onPairingEnded(() => {
  clearCustomers().catch((error) => {
    console.error("[sync] could not clear the customers saved on this till:", error);
  });
});

const REFRESH_EVERY_MS = 60_000;
let timer: ReturnType<typeof setInterval> | null = null;

/** Syncs now and every minute. Safe to call again: it restarts the timer. */
export function startCustomerSync(): void {
  void syncCustomers();
  if (timer) clearInterval(timer);
  timer = setInterval(() => void syncCustomers(), REFRESH_EVERY_MS);
}
