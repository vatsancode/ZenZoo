/**
 * The one place POS screens/features reach the backend from. Nothing else
 * in this app should call `fetch` directly - that's what keeps this app
 * able to become offline-first later without a UI rewrite (see README).
 *
 * A paired till sends its access token as a Bearer header. When the server answers 401 the token is
 * renewed once with the refresh token and the request is repeated. If the renewal itself is refused
 * (the till was switched off, or the refresh token is no good) the till forgets its pairing and
 * the app returns to the pairing screen. A network failure never does that: an offline till stays
 * paired.
 */

import { clearSession, loadSession, saveSession, type DeviceSession } from "./deviceSession";

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000";

/** Renew a little early so a request doesn't leave with a token about to die. */
const RENEW_BEFORE_MS = 60_000;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    /** From a 429: how many seconds until the till may try again. */
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** The server could not be reached at all (no internet, server down). */
export class NetworkError extends Error {
  constructor() {
    super("Can't reach the server. Check the internet and try again.");
    this.name = "NetworkError";
  }
}

// --- the till being switched off -------------------------------------------------------------

type EndedListener = () => void;
const endedListeners = new Set<EndedListener>();
let endedNotice: string | null = null;

/** Called when the till loses its pairing (switched off by admin). Returns an unsubscribe. */
export function onPairingEnded(listener: EndedListener): () => void {
  endedListeners.add(listener);
  return () => {
    endedListeners.delete(listener);
  };
}

/** The reason the pairing screen should show, once. */
export function takePairingEndedNotice(): string | null {
  const notice = endedNotice;
  endedNotice = null;
  return notice;
}

async function endPairing(notice: string): Promise<void> {
  await clearSession();
  endedNotice = notice;
  endedListeners.forEach((listener) => listener());
}

// --- plain requests ---------------------------------------------------------------------------

async function errorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? fallback;
  } catch {
    return fallback;
  }
}

async function send(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new NetworkError();
  }
}

/** For calls made before the till has any token (pairing). */
export async function apiPostPublic<T>(path: string, body: unknown): Promise<T> {
  const response = await send(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new ApiError(await errorMessage(response, `POST ${path} failed`), response.status);
  }
  return (await response.json()) as T;
}

// --- renewing the tokens ----------------------------------------------------------------------

interface RefreshResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

// Rotation breaks if two renewals race (the second would present an already-swapped token and look
// like theft), so everything waiting on a renewal shares this one.
let renewing: Promise<DeviceSession> | null = null;

function renew(): Promise<DeviceSession> {
  renewing ??= (async () => {
    const session = await loadSession();
    if (!session) throw new ApiError("This till needs to be paired.", 401);

    // A network failure here propagates as NetworkError and keeps the pairing: an offline till
    // must stay paired and try again later.
    const response = await send("/pos/token/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    });

    if (response.status === 401) {
      await endPairing(
        await errorMessage(response, "This till has been switched off. Ask admin to pair it again."),
      );
      throw new ApiError("This till needs to be paired.", 401);
    }
    if (!response.ok) {
      throw new ApiError(await errorMessage(response, "Couldn't renew sign-in."), response.status);
    }

    const next = (await response.json()) as RefreshResponse;
    const updated: DeviceSession = {
      ...session,
      accessToken: next.accessToken,
      refreshToken: next.refreshToken,
      accessExpiresAt: new Date(Date.now() + next.expiresIn * 1000).toISOString(),
    };
    await saveSession(updated);
    return updated;
  })().finally(() => {
    renewing = null;
  });
  return renewing;
}

async function validSession(): Promise<DeviceSession> {
  const session = await loadSession();
  if (!session) throw new ApiError("This till needs to be paired.", 401);
  if (new Date(session.accessExpiresAt).getTime() - Date.now() < RENEW_BEFORE_MS) {
    return renew();
  }
  return session;
}

async function authed(path: string, init: RequestInit): Promise<Response> {
  const call = (session: DeviceSession) =>
    send(path, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${session.accessToken}` },
    });

  let response = await call(await validSession());
  if (response.status === 401) {
    response = await call(await renew());
  }
  return response;
}

export async function apiGet<T>(path: string): Promise<T> {
  const response = await authed(path, {});
  if (!response.ok) {
    throw new ApiError(await errorMessage(response, `GET ${path} failed`), response.status);
  }
  return (await response.json()) as T;
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const response = await authed(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const retry = Number(response.headers.get("Retry-After"));
    throw new ApiError(
      await errorMessage(response, `POST ${path} failed`),
      response.status,
      Number.isFinite(retry) && retry > 0 ? retry : undefined,
    );
  }
  return (await response.json()) as T;
}
