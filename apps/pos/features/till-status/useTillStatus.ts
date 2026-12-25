import { useSyncExternalStore } from "react";
import { isPinNeeded, sessionVersion, subscribeTillSession } from "../../services/api/tillSession";
import { contactSnapshot, subscribeContact } from "../../services/connection/contact";
import { timeLeft } from "../../services/connection/offlineTime";

export interface TillStatus {
  /** Set when no new bill may be started, with the reason. Open bills can still be paid. */
  noNewBills: string | null;
  /** The PIN was changed in Admin: sign in again once the open bills are done. */
  pinNeeded: boolean;
  /** What to show the cashier, or null when all is well. */
  notice: { tone: "warning" | "danger"; text: string } | null;
}

const STOPPED = "Offline for 3 days. Connect to the internet to start new bills.";
const NEW_PIN = "The PIN was changed. Finish the open bills, then sign in with the new PIN.";

/** Whether this till may start new bills (docs/pos-step-f-logic.md), kept up to date. */
export function useTillStatus(): TillStatus {
  const contact = useSyncExternalStore(subscribeContact, contactSnapshot, contactSnapshot);
  useSyncExternalStore(subscribeTillSession, sessionVersion, sessionVersion);
  const pinNeeded = isPinNeeded();

  if (contact.stage === "stop") {
    return { noNewBills: STOPPED, pinNeeded, notice: { tone: "danger", text: STOPPED } };
  }
  if (pinNeeded) {
    return { noNewBills: NEW_PIN, pinNeeded, notice: { tone: "warning", text: NEW_PIN } };
  }
  if (contact.stage === "warn") {
    const text = `No internet for over a day. Connect within ${timeLeft(contact.offlineMs)} to keep selling.`;
    return { noNewBills: null, pinNeeded, notice: { tone: "warning", text } };
  }
  return { noNewBills: null, pinNeeded, notice: null };
}
