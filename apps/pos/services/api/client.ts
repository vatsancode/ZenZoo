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

import { noteServerAnswered } from "../connection/contact";
import { clearSession, loadSession, saveSession, type DeviceSession } from "./deviceSession";
import { forgetOfflinePin } from "./offlinePin";

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000";

/** Renew a little early so a request doesn't leave with a token about to die. */
const RENEW_BEFORE_MS = 60_000;

/**
 * How long any other request may take, unless it asks for longer. React Native never gives up by
 * itself, and one request left waiting would hold up every later sync of its kind.
 */
const REQUEST_TIMEOUT_MS = 15_000;

/**
 * A renewal with no answer by now is given up on, so a dead Wi-Fi can't hold up everything waiting
 * for it. The server takes a repeat with the same token as a retry if its answer was lost.
 */
const RENEW_TIMEOUT_MS = 20_000;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    /** From a 429: how many seconds until the till may try again. */
    public readonly retryAfterSeconds?: number,
    /** The server's own name for the problem, when it gave one. */
    public readonly code?: string,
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

/** The server did not answer in time. The request may still have been carried out. */
export class TimeoutError extends NetworkError {
  constructor() {
    super();
    this.name = "TimeoutError";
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

async function endPairing(notice: string | null): Promise<void> {
  await clearSession();
  await forgetOfflinePin();
  endedNotice = notice;
  endedListeners.forEach((listener) => listener());
}

// --- plain requests ---------------------------------------------------------------------------

async function errorBody(response: Response): Promise<{ error?: string; code?: string }> {
  try {
    return (await response.json()) as { error?: string; code?: string };
  } catch {
    return {};
  }
}

async function errorMessage(response: Response, fallback: string): Promise<string> {
  return (await errorBody(response)).error ?? fallback;
}

async function errorFrom(response: Response, fallback: string): Promise<ApiError> {
  const { error, code } = await errorBody(response);
  const retry = Number(response.headers.get("Retry-After"));
  return new ApiError(
    error ?? fallback,
    response.status,
    Number.isFinite(retry) && retry > 0 ? retry : undefined,
    code,
  );
}

async function send(
  path: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    return await fetch(`${API_URL}${path}`, { ...init, signal: controller.signal });
  } catch {
    throw timedOut ? new TimeoutError() : new NetworkError();
  } finally {
    clearTimeout(timer);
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

// New tokens the tablet's storage refused, and the refresh token they replace. Saving is tried again
// with these: asking the server for more each time would run into its limit, which every till on the
// shop's Wi-Fi shares.
let unsaved: { replaces: string; session: DeviceSession } | null = null;

/** Tokens may only be used once they are on the tablet (see saveSession). */
async function keep(session: DeviceSession, replaces: string): Promise<DeviceSession> {
  unsaved = { replaces, session };
  try {
    await saveSession(session);
  } catch (error) {
    // The storage is in trouble, not the pairing. A 503 makes every caller keep its work and try
    // later.
    console.error("[api] could not save this till's new sign-in keys:", error);
    throw new ApiError("This till couldn't save its sign-in. Trying again soon.", 503);
  }
  unsaved = null;
  return session;
}

function renew(): Promise<DeviceSession> {
  renewing ??= (async () => {
    const session = await loadSession();
    if (!session) throw new ApiError("This till needs to be paired.", 401);

    if (unsaved?.replaces === session.refreshToken) {
      return keep(unsaved.session, unsaved.replaces);
    }

    // A network failure here propagates as NetworkError and keeps the pairing: an offline till
    // must stay paired and try again later.
    const response = await send(
      "/pos/token/refresh",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      },
      RENEW_TIMEOUT_MS,
    );

    if (response.status === 401) {
      await endPairing(
        await errorMessage(
          response,
          "This till has been switched off. Ask admin to pair it again.",
        ),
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
    return keep(updated, session.refreshToken);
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

async function authed(path: string, init: RequestInit, timeoutMs?: number): Promise<Response> {
  const call = (session: DeviceSession) =>
    send(
      path,
      {
        ...init,
        headers: { ...init.headers, Authorization: `Bearer ${session.accessToken}` },
      },
      timeoutMs,
    );

  let response = await call(await validSession());
  if (response.status === 401 && !(await isSignInRequired(response))) {
    response = await call(await renew());
  }
  return response;
}

/**
 * A 401 with code SIGN_IN_REQUIRED means the cashier's PIN session is gone, not the till's own
 * token: renewing the device token cannot fix it (and every renewal swaps the refresh token, which
 * is a risk for nothing). The caller gets the 401 and asks for the PIN again.
 */
async function isSignInRequired(response: Response): Promise<boolean> {
  try {
    const data = (await response.clone().json()) as { code?: string };
    return data.code === "SIGN_IN_REQUIRED";
  } catch {
    return false;
  }
}

/** The body of a good answer. Only a readable one proves it was our server, not a log-in page. */
async function answerFrom<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T;
  noteServerAnswered();
  return data;
}

export async function apiGet<T>(path: string, headers?: Record<string, string>): Promise<T> {
  const response = await authed(path, { headers });
  if (!response.ok) {
    throw await errorFrom(response, `GET ${path} failed`);
  }
  return answerFrom<T>(response);
}

/** PUT for the calls that need the signed-in person too: pass their till-session header. */
export async function apiPut<T>(
  path: string,
  body: unknown,
  headers?: Record<string, string>,
): Promise<T> {
  const response = await authed(path, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw await errorFrom(response, `PUT ${path} failed`);
  }
  return answerFrom<T>(response);
}

export async function apiPost<T>(
  path: string,
  body: unknown,
  options?: { timeoutMs?: number },
): Promise<T> {
  const response = await authed(
    path,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    options?.timeoutMs,
  );
  if (!response.ok) {
    throw await errorFrom(response, `POST ${path} failed`);
  }
  return answerFrom<T>(response);
}

/** Tells the server this tablet lets go of its pairing, and forgets it here once it knows. */
export async function disconnectTablet(): Promise<void> {
  await apiPost("/pos/disconnect", {});
  await endPairing(null);
}

// --- being told by the server ---------------------------------------------------------------------

/** The server says something at least every 25 seconds, so a line this quiet is dead. */
const SILENT_MS = 60_000;

/**
 * Keeps a connection open on which the server says when something changed (server-sent events).
 * `onEnd` is called once, whatever ended it, but not after closing it from here. Returns the closer.
 * XMLHttpRequest, because React Native's fetch only hands over an answer once it is complete.
 */
export async function openEvents(
  path: string,
  onEvent: () => void,
  onEnd: () => void,
): Promise<() => void> {
  const session = await validSession();
  const xhr = new XMLHttpRequest();
  let read = 0;
  let over = false;
  let silence: ReturnType<typeof setTimeout>;

  function finish(tell: boolean) {
    if (over) return;
    over = true;
    clearTimeout(silence);
    xhr.abort();
    if (tell) onEnd();
  }
  function heard() {
    clearTimeout(silence);
    silence = setTimeout(() => finish(true), SILENT_MS);
  }

  xhr.open("GET", `${API_URL}${path}`);
  xhr.setRequestHeader("Authorization", `Bearer ${session.accessToken}`);
  xhr.onprogress = () => {
    if (over || xhr.status !== 200) return;
    heard();
    // Whole messages only: the last one may still be on its way.
    const end = xhr.responseText.lastIndexOf("\n\n");
    if (end < read) return;
    const fresh = xhr.responseText.slice(read, end);
    read = end + 2;
    if (fresh.includes("data:")) onEvent();
  };
  xhr.onloadend = () => finish(true);
  xhr.send();
  heard();
  return () => finish(false);
}
