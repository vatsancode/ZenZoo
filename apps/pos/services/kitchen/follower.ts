import NetInfo from "@react-native-community/netinfo";
import { AppState } from "react-native";
import { ApiError, NetworkError, openEvents } from "../api/client";

/**
 * Keeps a tablet in step with the server's kitchen orders. The server says when something changed
 * (openEvents); looking once a minute covers a connection that died unnoticed. The till and the
 * kitchen screen both use it, each with its own round.
 */

const TICK_MS = 60_000;
const FIRST_RETRY_MS = 2_000;
const LAST_RETRY_MS = 30_000;

/** 2s, 4s, 8s... up to 30 seconds, varied so that a shop's tablets don't all return together. */
function retryDelay(failures: number): number {
  const base = Math.min(FIRST_RETRY_MS * 2 ** Math.max(failures - 1, 0), LAST_RETRY_MS);
  return Math.round(base * (0.75 + Math.random() * 0.5));
}

/** Our server understood and said no: asking again gets the same answer. */
export function isRefusal(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    error.code !== undefined &&
    [400, 403, 404, 409].includes(error.status)
  );
}

interface FollowerOptions {
  /** Sends what waits, then reads the orders. Throws when the server can't be reached. */
  round: () => Promise<void>;
  /** Whether to keep a connection open, and to try again soon after a failure. */
  wanted: () => boolean;
  /** The last round failed, or worked again. */
  onStuck: (stuck: boolean) => void;
}

export interface Follower {
  /** A round now, or once more after the one that is running. */
  sync: () => Promise<void>;
  /** Follows for as long as the app is open, or until stopped. Safe to call again. */
  start: () => void;
  stop: () => void;
}

export function createFollower({ round, wanted, onStuck }: FollowerOptions): Follower {
  let active = true;

  // --- one round ---

  let running = false;
  let askedAgain = false;
  let failures = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  function clearRetry() {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
  }

  async function sync(): Promise<void> {
    if (running) {
      askedAgain = true;
      return;
    }
    running = true;
    clearRetry();
    let failed: unknown = null;
    do {
      askedAgain = false;
      failed = null;
      try {
        await round();
      } catch (error) {
        failed = error;
      }
    } while (askedAgain && !failed);
    running = false;

    const following = active && wanted();
    if (!failed) {
      failures = 0;
      onStuck(false);
      if (following) connect();
      else disconnect();
      return;
    }
    if (!(failed instanceof NetworkError || failed instanceof ApiError)) {
      console.error("[kitchen] a round failed:", failed);
    }
    failures += 1;
    onStuck(true);
    // With nothing to send or follow, it just looks again at the next tick.
    if (!following) return;
    const asked = failed instanceof ApiError ? (failed.retryAfterSeconds ?? 0) * 1000 : 0;
    clearRetry();
    retryTimer = setTimeout(() => void sync(), Math.max(asked, retryDelay(failures)));
  }

  // --- being told when to look ---

  let connected = false;
  let close: (() => void) | null = null;
  /** The connection that counts; an earlier one that is still opening is closed as soon as it is. */
  let latest: object | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  /** Connections in a row that ended without a word from the server. */
  let silentEnds = 0;

  function connect(): void {
    if (connected || reconnectTimer) return;
    connected = true;
    const opening = {};
    latest = opening;
    const ended = () => {
      if (latest !== opening) return;
      connected = false;
      close = null;
      silentEnds += 1;
      // Looks first: that says whether the server can be reached, and connects again if so.
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        void sync();
      }, retryDelay(silentEnds));
    };
    const told = () => {
      silentEnds = 0;
      void sync();
    };
    openEvents("/pos/kitchen/events", told, ended)
      .then((closer) => {
        if (latest === opening) close = closer;
        else closer();
      })
      .catch(ended);
  }

  function disconnect(): void {
    latest = null;
    connected = false;
    close?.();
    close = null;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  // --- for as long as it runs ---

  let endAll: (() => void) | null = null;

  function start(): void {
    if (endAll) return;
    active = true;
    void sync();
    const tick = setInterval(() => {
      if (active) void sync();
    }, TICK_MS);
    let online: boolean | null = null;
    const endNet = NetInfo.addEventListener((state) => {
      const now = state.isConnected === true && state.isInternetReachable !== false;
      // Going offline too: the round fails, and the screen says so at once.
      if (active && online !== null && now !== online) void sync();
      online = now;
    });
    const app = AppState.addEventListener("change", (next) => {
      active = next === "active";
      if (active) void sync();
      else {
        clearRetry();
        disconnect();
      }
    });
    endAll = () => {
      clearInterval(tick);
      endNet();
      app.remove();
    };
  }

  function stop(): void {
    endAll?.();
    endAll = null;
    active = false;
    clearRetry();
    disconnect();
  }

  return { sync, start, stop };
}
