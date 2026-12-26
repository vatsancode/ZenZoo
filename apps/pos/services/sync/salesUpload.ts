import NetInfo from "@react-native-community/netinfo";
import { AppState } from "react-native";
import { ApiError, NetworkError, TimeoutError, apiPost } from "../api/client";
import { getPairedTill, isKitchen } from "../api/deviceSession";
import {
  applyOutcomes,
  backfillStoreIds,
  makeAllDue,
  nextDueAt,
  releaseBatch,
  takeBatch,
  type QueuedSale,
  type SaleOutcome,
} from "../local-db/outbox";

/**
 * Sends the sales the till has saved to the server (docs/pos-step-c-logic.md). Selling never waits
 * for it, and a sale leaves the queue only when the server says it has it, so sending twice is
 * always safe. Needs the till's pairing only - no PIN - and works only while the app is open.
 */

/** The numbers behind the behaviour. Tests change them; nothing else should. */
export const tuning = {
  /** After a sale is saved: quick sales in a row travel together. */
  debounceMs: 2_000,
  /** The safety net that catches anything the other moments missed. */
  tickMs: 60_000,
  /** A request with no answer by now is given up on (it may still have been carried out). */
  requestTimeoutMs: 60_000,
  maxBatch: 20,
  /** The server accepts 1 MB; this leaves room. A larger sale goes alone. */
  maxBytes: 500_000,
  baseDelayMs: 5_000,
  maxDelayMs: 5 * 60_000,
  /** Where the answer to "how long do we wait?" gets its variety. */
  random: Math.random,
};

/** 5s, 10s, 20s... up to 5 minutes, each varied by a quarter either way so tills don't return together. */
export function waitFor(failures: number): number {
  const base = Math.min(tuning.baseDelayMs * 2 ** Math.max(failures - 1, 0), tuning.maxDelayMs);
  return Math.round(base * (0.75 + tuning.random() * 0.5));
}

// --- what the screens can show ------------------------------------------------------------------

export type UploadPhase = "idle" | "sending" | "waiting";
type Listener = () => void;
const listeners = new Set<Listener>();
let phase = "idle" as UploadPhase;
/** When it will try again after a failure, or null. */
let retryAt = null as number | null;

export function subscribeUpload(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// A new object each time something changes, so a screen reading it by identity re-renders.
let snapshot = { phase, retryAt };
/** What the uploader is doing now: sending, waiting to try again (and when), or nothing. */
export function uploadSnapshot() {
  return snapshot;
}

function setPhase(next: UploadPhase, at: number | null = null) {
  if (phase === next && retryAt === at) return;
  phase = next;
  retryAt = at;
  snapshot = { phase, retryAt };
  listeners.forEach((listener) => listener());
}

// --- the runner ---------------------------------------------------------------------------------

let running = false;
let askedAgain = false;
/** Consecutive failed requests: drives the waiting time. */
let failures = 0;
let blockedUntil = 0;
let batchSize = tuning.maxBatch;
let wakeTimer: ReturnType<typeof setTimeout> | null = null;
let dueTimer: ReturnType<typeof setTimeout> | null = null;
let started = false;

function clearTimer(timer: ReturnType<typeof setTimeout> | null) {
  if (timer) clearTimeout(timer);
}

function answerFor(sale: QueuedSale, reply: Reply | undefined): SaleOutcome {
  // No answer for a sale, or one the server doesn't know how to say: it waits and goes again.
  const later: SaleOutcome = { id: sale.id, kind: "retry", retryAt: laterFor(sale.attempts) };
  if (!reply) return later;
  switch (reply.result) {
    case "saved":
    case "already_saved":
      return {
        id: sale.id,
        kind: "uploaded",
        number: reply.saleNumber ?? "",
        flags: Array.isArray(reply.flags) ? reply.flags : [],
      };
    case "held":
      return {
        id: sale.id,
        kind: "held",
        reason: reply.reason ?? "The server is holding this sale.",
      };
    case "rejected":
      return {
        id: sale.id,
        kind: "rejected",
        reason: reply.reason ?? "The server refused this sale.",
      };
    default:
      return later;
  }
}

/** A sale answered "retry" waits on its own, so it never holds up the others. */
function laterFor(attempts: number): string {
  return new Date(Date.now() + waitFor(attempts)).toISOString();
}

interface Reply {
  id?: string;
  result?: string;
  reason?: string;
  saleNumber?: string;
  flags?: string[];
}

/** One request for one batch. Returns false when the round should stop. */
async function sendBatch(all: QueuedSale[]): Promise<boolean> {
  // A saved copy that can't be read can never be sent. It is set aside here, so it can't spoil
  // the request for the sales beside it, round after round.
  const damaged: QueuedSale[] = [];
  const batch = all.filter((sale) => {
    try {
      JSON.parse(sale.payload);
      return true;
    } catch {
      damaged.push(sale);
      return false;
    }
  });
  if (damaged.length > 0) {
    await applyOutcomes(
      damaged.map((sale) => ({
        id: sale.id,
        kind: "unreadable" as const,
        reason: "This sale's saved copy is damaged, so it can't be sent.",
      })),
    );
  }
  if (batch.length === 0) return true;
  const ids = batch.map((sale) => sale.id);
  const stop = async (delayMs: number | null) => {
    await releaseBatch(ids);
    if (delayMs !== null) {
      failures += 1;
      blockedUntil = Date.now() + delayMs;
    }
    return false;
  };
  const attention = async (kind: "too_large" | "unreadable", reason: string) => {
    await applyOutcomes(batch.map((sale) => ({ id: sale.id, kind, reason })));
    return true;
  };

  let results: Reply[];
  try {
    const sales = batch.map((sale) => JSON.parse(sale.payload) as unknown);
    const body = await apiPost<{ results?: Reply[] }>(
      "/pos/sales/batch",
      { sales },
      { timeoutMs: tuning.requestTimeoutMs },
    );
    results = Array.isArray(body.results) ? body.results : [];
  } catch (error) {
    if (error instanceof TimeoutError) {
      // Slow: smaller batches are easier on the server. The server may well have saved them.
      batchSize = Math.max(1, Math.floor(batch.length / 2));
      return stop(waitFor(failures + 1));
    }
    if (error instanceof NetworkError) return stop(waitFor(failures + 1));
    if (error instanceof ApiError) {
      if (error.status === 413) {
        if (batch.length === 1) {
          return attention("too_large", "This sale is too large to send.");
        }
        batchSize = Math.max(1, Math.floor(batch.length / 2));
        await releaseBatch(ids);
        return true;
      }
      if (error.status === 400) {
        if (batch.length === 1) {
          return attention("unreadable", "The server could not read this sale.");
        }
        // One bad sale spoils the request: one at a time finds it.
        batchSize = 1;
        await releaseBatch(ids);
        return true;
      }
      if (error.status === 429) {
        return stop((error.retryAfterSeconds ?? 60) * 1000);
      }
      // 401 means the till was switched off (the app returns to pairing by itself); anything else
      // is a server problem. Either way the sales wait.
      return stop(waitFor(failures + 1));
    }
    console.error("[upload] could not send sales:", error);
    return stop(waitFor(failures + 1));
  }

  const outcomes = batch.map((sale, index) => {
    // Answers come in the order sent; the id is checked in case the server skipped one.
    const reply =
      results[index]?.id === sale.id ? results[index] : results.find((r) => r.id === sale.id);
    return answerFor(sale, reply);
  });
  try {
    await applyOutcomes(outcomes);
  } catch (error) {
    // Could not save the answers: the sales stay queued and are sent again - already_saved is the
    // server's answer next time.
    console.error("[upload] could not record the server's answers:", error);
    return stop(waitFor(failures + 1));
  }
  failures = 0;
  batchSize = Math.min(tuning.maxBatch, batchSize * 2);
  return true;
}

/** Sales left on a tablet that is now a kitchen screen stay safe until it is a till again. */
async function sellingTill() {
  const tablet = await getPairedTill();
  return tablet && !isKitchen(tablet) ? tablet : null;
}

async function drain(): Promise<void> {
  const till = await sellingTill();
  if (!till) return;
  await backfillStoreIds();
  for (;;) {
    if (Date.now() < blockedUntil) return;
    const batch = await takeBatch({
      storeId: till.storeId,
      limit: batchSize,
      maxBytes: tuning.maxBytes,
    });
    if (batch.length === 0) return;
    setPhase("sending");
    if (!(await sendBatch(batch))) return;
  }
}

/** After a round: the next time something is due, and what the screens should say. */
async function scheduleNext(): Promise<void> {
  clearTimer(dueTimer);
  dueTimer = null;
  const till = await sellingTill();
  if (!till) {
    setPhase("idle");
    return;
  }
  const now = Date.now();
  const due = await nextDueAt(till.storeId);
  const blocked = blockedUntil > now;
  const at = due === null ? null : Math.max(due, blocked ? blockedUntil : 0);
  if (blocked && due !== null) setPhase("waiting", blockedUntil);
  else setPhase("idle");
  // Even a sale that fell due while this round was finishing gets its turn: nothing else would
  // wake it (a few ms of slack lets a timer that fires a hair early try again).
  if (at !== null) dueTimer = setTimeout(() => void run(), Math.max(at - now, 0) + 5);
}

/** Starts a round, or - if one is running - asks for one more when it ends. */
async function run(): Promise<void> {
  if (running) {
    askedAgain = true;
    return;
  }
  running = true;
  try {
    do {
      askedAgain = false;
      try {
        await drain();
      } catch (error) {
        console.error("[upload] a round failed:", error);
        failures += 1;
        blockedUntil = Date.now() + waitFor(failures);
      }
    } while (askedAgain);
  } finally {
    running = false;
  }
  await scheduleNext().catch((error) =>
    console.error("[upload] could not plan the next try:", error),
  );
}

// --- what wakes it -----------------------------------------------------------------------------

/** A sale was saved: shortly after, so quick sales in a row travel together. */
export function wakeUploader(): void {
  if (wakeTimer) return;
  wakeTimer = setTimeout(() => {
    wakeTimer = null;
    void run();
  }, tuning.debounceMs);
}

/** "Send now": the waiting time is forgotten and every waiting sale is due. */
export async function uploadNow(): Promise<void> {
  failures = 0;
  blockedUntil = 0;
  await makeAllDue();
  await run();
}

/** Starts the uploader for as long as the app is open. Safe to call again. */
export function startSalesUpload(): void {
  if (started) {
    void run();
    return;
  }
  started = true;
  void run();
  setInterval(() => void run(), tuning.tickMs);

  let online: boolean | null = null;
  NetInfo.addEventListener((state) => {
    const now = state.isConnected === true && state.isInternetReachable !== false;
    // Coming back is worth trying at once; the waiting time was for the connection that failed.
    if (now && online === false) {
      failures = 0;
      blockedUntil = 0;
      void run();
    }
    online = now;
  });
  AppState.addEventListener("change", (next) => {
    if (next === "active") void run();
  });
}

/** For tests: forgets everything, as a fresh start of the app would. */
export function resetUploaderForTests(): void {
  clearTimer(wakeTimer);
  clearTimer(dueTimer);
  wakeTimer = null;
  dueTimer = null;
  running = false;
  askedAgain = false;
  failures = 0;
  blockedUntil = 0;
  batchSize = tuning.maxBatch;
  phase = "idle";
  retryAt = null;
  snapshot = { phase, retryAt };
}
