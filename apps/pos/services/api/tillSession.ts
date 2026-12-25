/**
 * Who is signed in on this till right now. Kept in memory only: closing the app signs the person
 * out, which is the safer default for a shared till. The token is what menu, customer and payment
 * method updates send (alongside the device token). A person who signed in offline has no token until
 * services/sync/sessionKeeper.ts gets one.
 */

export interface SignedInStaff {
  id: string;
  name: string;
  role: string;
}

export interface TillSession {
  token: string;
  /** ISO time the sign-in stops working. */
  expiresAt: string;
  staff: SignedInStaff;
}

let current: TillSession | null = null;
let signedIn: SignedInStaff | null = null;
/** The PIN they typed, never saved: used to get a token quietly once the server can be reached. */
let heldPin: string | null = null;
let pinNeeded = false;
let version = 0;

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeTillSession(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function changed(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

/** Changes on every sign-in and sign-out, so slow work can tell it is out of date. */
export function sessionVersion(): number {
  return version;
}

export function setTillSession(session: TillSession, pin: string): void {
  current = session;
  signedIn = session.staff;
  heldPin = pin;
  pinNeeded = false;
  changed();
}

/** Signed in against the tablet's own copy of the PIN check: no token yet. */
export function setOfflineSignIn(staff: SignedInStaff, pin: string): void {
  current = null;
  signedIn = staff;
  heldPin = pin;
  pinNeeded = false;
  changed();
}

/**
 * Who a sale is recorded against: the last person to sign in, until sign-out or the app closes.
 * Unlike the session token this does not run out, so a till with no connection keeps selling past
 * the token's 12 hours.
 */
export function getSignedInStaff(): SignedInStaff | null {
  return signedIn;
}

/** The signed-in person, or null when nobody is signed in or the session has run out. */
export function getTillSession(): TillSession | null {
  if (current && new Date(current.expiresAt).getTime() <= Date.now()) current = null;
  return current;
}

/** The PIN to sign in with again quietly, or null when nobody is signed in or it was refused. */
export function getHeldPin(): string | null {
  return heldPin;
}

/**
 * The PIN has changed, so it must be typed again. The person stays signed in until the open bills
 * are done: a customer may be waiting.
 */
export function askForPin(): void {
  if (!signedIn || pinNeeded) return;
  heldPin = null;
  pinNeeded = true;
  changed();
}

export function isPinNeeded(): boolean {
  return pinNeeded;
}

export function signOut(): void {
  current = null;
  signedIn = null;
  heldPin = null;
  pinNeeded = false;
  changed();
}
