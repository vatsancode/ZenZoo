import {
  applyPage,
  clearChange,
  getCursors,
  markPulled,
  pendingChanges,
  refreshCatalogueState,
  revertChange,
  type CataloguePage,
} from "../catalogue/catalogueRepo";
import { apiGet, apiPut, ApiError, NetworkError } from "../api/client";
import { getTillSession } from "../api/tillSession";

/**
 * Keeps the till's catalogue in step with the server.
 *  1. Sends any on/off switches made on the till (oldest first) - so the server's answer comes back
 *     in the pull below and "latest change wins" holds.
 *  2. Pulls changes page by page, each page saved locally in one transaction with its cursor.
 * Billing never waits for this: it reads the local copy. Runs one at a time; calling it again while
 * it runs does nothing. Returns false when it could not finish (offline, signed out, server busy).
 */
let running = false;

function sessionHeaders(): Record<string, string> | null {
  const session = getTillSession();
  return session ? { "X-Till-Session": session.token } : null;
}

async function sendPendingSwitches(headers: Record<string, string>): Promise<void> {
  for (const change of await pendingChanges()) {
    const path =
      change.target === "item"
        ? `/pos/catalogue/items/${change.target_id}/status`
        : `/pos/catalogue/variants/${change.target_id}/status`;
    try {
      await apiPut(path, { enabled: change.enabled === 1 }, headers);
      await clearChange(change);
    } catch (error) {
      // Offline, signed out or server trouble: keep it queued and try next time.
      if (error instanceof NetworkError) throw error;
      if (error instanceof ApiError && (error.status >= 500 || error.status === 401)) throw error;
      // Refused for good (no permission, item gone, wrong store): the server kept its own value.
      await revertChange(change);
    }
  }
}

export async function syncCatalogue(): Promise<boolean> {
  if (running) return false;
  const headers = sessionHeaders();
  if (!headers) return false;
  running = true;
  try {
    await sendPendingSwitches(headers);

    let cursors = await getCursors();
    // Only the first request replays the last couple of minutes (to catch changes the server saved
    // late); the pages after it use the exact bookmark, so paging always ends.
    let replay = true;
    for (;;) {
      const page = await apiGet<CataloguePage>(
        `/pos/sync/catalogue?items=${encodeURIComponent(cursors.items)}&variants=${encodeURIComponent(
          cursors.variants,
        )}${replay ? "&replay=1" : ""}`,
        headers,
      );
      replay = false;
      await applyPage(page);
      cursors = page.next;
      if (!page.hasMore) break;
    }
    await markPulled();
    await refreshCatalogueState();
    return true;
  } catch (error) {
    if (!(error instanceof NetworkError || error instanceof ApiError)) {
      console.error("[sync] catalogue sync failed:", error);
    }
    return false;
  } finally {
    running = false;
  }
}

const REFRESH_EVERY_MS = 60_000;
let timer: ReturnType<typeof setInterval> | null = null;

/**
 * Loads what the till already has, then syncs now and every minute (the pull only sends what
 * changed, so an idle minute costs one tiny request). Safe to call again: it restarts the timer.
 */
export function startCatalogueSync(): () => void {
  refreshCatalogueState().catch((error) => {
    console.error("[sync] could not load the catalogue saved on this till:", error);
  });
  void syncCatalogue();
  if (timer) clearInterval(timer);
  timer = setInterval(() => void syncCatalogue(), REFRESH_EVERY_MS);
  return () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
}
