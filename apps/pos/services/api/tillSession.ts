/**
 * Who is signed in on this till right now. Kept in memory only: closing the app signs the person
 * out, which is the safer default for a shared till. The token is what later sales requests send
 * (alongside the device token) so each sale is stamped with the person and the till.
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

export function setTillSession(session: TillSession): void {
  current = session;
  signedIn = session.staff;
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

export function signOut(): void {
  current = null;
  signedIn = null;
}
