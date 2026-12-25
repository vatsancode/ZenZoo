import { AppState } from "react-native";
import { readDeviceSetting, saveDeviceSetting } from "../local-db/deviceSettings";
import {
  advanceClock,
  offlineMs,
  stageAfter,
  startClock,
  type OfflineClock,
  type OfflineStage,
} from "./offlineTime";

/**
 * Keeps, on the tablet, how long it is since the server last answered this till, so the count
 * carries on through closing the app. services/api/client.ts reports every answer.
 */
const SETTING = "server_contact";
const TICK_MS = 60_000;

let clock: OfflineClock | null = null;
let loading: Promise<void> | null = null;
let savedAt = 0;

export interface ContactState {
  stage: OfflineStage;
  offlineMs: number;
}

type Listener = () => void;
const listeners = new Set<Listener>();
// The same object until something shown changes, so a screen reading it by identity re-renders
// only then.
let snapshot: ContactState = { stage: "ok", offlineMs: 0 };

export function subscribeContact(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function contactSnapshot(): ContactState {
  return snapshot;
}

function publish(): void {
  const ms = clock ? offlineMs(clock) : 0;
  const stage = stageAfter(ms);
  if (stage === snapshot.stage && (stage !== "warn" || ms === snapshot.offlineMs)) return;
  snapshot = { stage, offlineMs: ms };
  listeners.forEach((listener) => listener());
}

function save(): void {
  savedAt = Date.now();
  saveDeviceSetting(SETTING, clock).catch((error) =>
    console.error("[contact] could not save the time offline:", error),
  );
}

function load(): Promise<void> {
  loading ??= readDeviceSetting<OfflineClock>(SETTING)
    .then((saved) => {
      // An answer that arrived while this was read is newer.
      clock ??= saved;
    })
    .catch((error) => {
      loading = null; // let the next call try again
      throw error;
    });
  return loading;
}

/** The server answered this till. */
export function noteServerAnswered(): void {
  const now = Date.now();
  const wasOffline = snapshot.stage !== "ok";
  clock = startClock(now);
  // Several requests a minute answer; one save a minute is enough.
  if (wasOffline || Math.abs(now - savedAt) >= TICK_MS) save();
  publish();
}

/** Brings the count up to now. */
export async function updateContact(): Promise<void> {
  await load();
  if (!clock) return;
  clock = advanceClock(clock, Date.now());
  save();
  publish();
}

/** Whether a PIN may be checked on the tablet. Never for a till the server hasn't answered yet. */
export async function offlineAllowed(): Promise<boolean> {
  await updateContact();
  return clock !== null && stageAfter(offlineMs(clock)) !== "stop";
}

let started = false;

/** Counts for as long as the app is open. Safe to call again. */
export function startContactWatch(): void {
  if (started) return;
  started = true;
  const update = () =>
    void updateContact().catch((error) =>
      console.error("[contact] could not read the time offline:", error),
    );
  update();
  setInterval(update, TICK_MS);
  AppState.addEventListener("change", (next) => {
    if (next === "active") update();
  });
}

/** For tests: forgets everything in memory, as closing the app would. */
export function resetContactForTests(): void {
  clock = null;
  loading = null;
  savedAt = 0;
  snapshot = { stage: "ok", offlineMs: 0 };
}
