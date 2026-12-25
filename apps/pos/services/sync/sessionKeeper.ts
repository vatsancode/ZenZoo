import NetInfo from "@react-native-community/netinfo";
import { AppState } from "react-native";
import { apiGet } from "../api/client";
import { getPairedTill } from "../api/deviceSession";
import { forgetPinSetAt, savedPinSetAt } from "../api/offlinePin";
import { signInOnServer } from "../api/pinSignIn";
import {
  askForPin,
  getHeldPin,
  getSignedInStaff,
  getTillSession,
  sessionVersion,
} from "../api/tillSession";
import { startSyncs } from "./startSyncs";

/**
 * Two things done quietly whenever the server can be reached (docs/pos-step-f-logic.md):
 *  - a person who signed in offline, or whose 12-hour token ran out, gets a token, so menu, customer
 *    and payment method updates carry on;
 *  - a till whose PIN was changed in Admin drops its copy of the old one and asks for the new one.
 */
const EVERY_MS = 60_000;
const PIN_CHECK_EVERY_MS = 5 * 60_000;

let running = false;
let pinCheckedAt = 0;

async function checkPinDate(): Promise<void> {
  const saved = await savedPinSetAt();
  if (saved === undefined || Math.abs(Date.now() - pinCheckedAt) < PIN_CHECK_EVERY_MS) return;
  const before = sessionVersion();
  let onServer: string | null;
  try {
    onServer = (await apiGet<{ pinSetAt: string | null }>("/pos/till-pin")).pinSetAt;
  } catch {
    return; // Offline, or a server without this yet: next time.
  }
  pinCheckedAt = Date.now();
  if (onServer === saved) return;
  await forgetPinSetAt(saved);
  // Someone who signed in while this was asked has just typed the new PIN.
  if (sessionVersion() === before) askForPin();
}

async function renewSession(): Promise<void> {
  const pin = getHeldPin();
  if (!pin || !getSignedInStaff() || getTillSession()) return;
  const saved = await savedPinSetAt();
  const before = sessionVersion();
  const answer = await signInOnServer(pin);
  if (answer.kind === "ok") startSyncs();
  if (answer.kind === "refused" && sessionVersion() === before) {
    if (saved !== undefined) await forgetPinSetAt(saved);
    askForPin();
  }
}

export async function keepSession(): Promise<void> {
  if (running || !(await getPairedTill())) return;
  running = true;
  try {
    await checkPinDate();
    await renewSession();
  } catch (error) {
    console.error("[session] could not keep the sign-in up to date:", error);
  } finally {
    running = false;
  }
}

let started = false;

/** Runs for as long as the app is open. Safe to call again. */
export function startSessionKeeper(): void {
  if (started) return;
  started = true;
  void keepSession();
  setInterval(() => void keepSession(), EVERY_MS);
  let online: boolean | null = null;
  NetInfo.addEventListener((state) => {
    const now = state.isConnected === true && state.isInternetReachable !== false;
    if (now && online === false) {
      pinCheckedAt = 0;
      void keepSession();
    }
    online = now;
  });
  AppState.addEventListener("change", (next) => {
    if (next === "active") void keepSession();
  });
}

/** For tests: the next check asks the server again, as a fresh start of the app would. */
export function resetSessionKeeperForTests(): void {
  running = false;
  pinCheckedAt = 0;
}
