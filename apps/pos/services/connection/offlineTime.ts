/**
 * How long the till has gone without an answer from the server (docs/pos-step-f-logic.md). Pure
 * arithmetic; contact.ts keeps the clock on the tablet.
 */
const HOUR_MS = 60 * 60 * 1000;

/** From here the till warns, but sells as usual. */
export const WARN_AFTER_MS = 24 * HOUR_MS;
/** From here there is no offline sign-in and no new bill until the server answers. */
export const STOP_AFTER_MS = 72 * HOUR_MS;

export type OfflineStage = "ok" | "warn" | "stop";

/**
 * Time is added up as it passes rather than taken from two dates, so setting the tablet's clock back
 * can't win more time.
 */
export interface OfflineClock {
  /** Time offline up to the latest moment the tablet's clock has shown. */
  usedMs: number;
  /** Time that passed while the tablet's clock was behind that moment. */
  behindMs: number;
  /** The latest moment the tablet's clock has shown. */
  highAt: number;
  /** When this was last brought up to date. */
  tickAt: number;
}

/** The server has just answered. */
export function startClock(now: number): OfflineClock {
  return { usedMs: 0, behindMs: 0, highAt: now, tickAt: now };
}

export function advanceClock(clock: OfflineClock, now: number): OfflineClock {
  if (now >= clock.highAt) {
    // The clock has caught up: the gap already holds the time counted while it was behind.
    const usedMs = clock.usedMs + Math.max(now - clock.highAt, clock.behindMs);
    return { usedMs, behindMs: 0, highAt: now, tickAt: now };
  }
  return {
    ...clock,
    behindMs: clock.behindMs + Math.max(now - clock.tickAt, 0),
    tickAt: now,
  };
}

export function offlineMs(clock: OfflineClock): number {
  return clock.usedMs + clock.behindMs;
}

export function stageAfter(ms: number): OfflineStage {
  if (ms >= STOP_AFTER_MS) return "stop";
  return ms >= WARN_AFTER_MS ? "warn" : "ok";
}

/** Whole hours before the till stops: "5 hours", "less than an hour". */
export function timeLeft(ms: number): string {
  const hours = Math.floor((STOP_AFTER_MS - ms) / HOUR_MS);
  if (hours < 1) return "less than an hour";
  return hours === 1 ? "1 hour" : `${hours} hours`;
}
