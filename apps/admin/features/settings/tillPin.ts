import { apiFetch } from "../../lib/apiFetch";
import { redirectToSignInIfUnauthorized } from "../../lib/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export const TILL_PIN_LENGTH = 4;

export interface TillPinStatus {
  isSet: boolean;
  /** ISO time the PIN was last set or changed. */
  changedAt: string | null;
}

/** A problem the person can fix, worded to be shown as it is. */
export class TillPinInputError extends Error {}

async function parseError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? "Something went wrong.";
  } catch {
    return "Something went wrong.";
  }
}

/** Whether a till PIN is set and when it last changed - never the PIN itself. */
export async function getTillPinStatus(): Promise<TillPinStatus> {
  const response = await apiFetch(`${API_URL}/till-pin`, { credentials: "include" });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new Error("Couldn't load the till PIN.");
  }
  return (await response.json()) as TillPinStatus;
}

/** Sets the PIN the first time, or changes it (which also needs the account password). */
export async function setTillPin(input: {
  pin: string;
  confirmPin: string;
  /** Only needed when changing an existing PIN. */
  password?: string;
}): Promise<TillPinStatus> {
  if (!new RegExp(`^\\d{${TILL_PIN_LENGTH}}$`).test(input.pin)) {
    throw new TillPinInputError(`The PIN must be ${TILL_PIN_LENGTH} digits.`);
  }
  if (input.pin !== input.confirmPin) {
    throw new TillPinInputError("The two PINs don't match.");
  }
  const response = await apiFetch(`${API_URL}/till-pin`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ pin: input.pin, password: input.password }),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new TillPinInputError(await parseError(response));
  }
  return (await response.json()) as TillPinStatus;
}

/** "just now", "3 days ago" - when the PIN was last changed. */
export function changedAgo(iso: string | null): string {
  if (!iso) return "";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}
