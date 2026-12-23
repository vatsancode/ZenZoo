export const NETWORK_ERROR_MESSAGE =
  "Couldn't reach the server. Check your connection and try again.";

/** Fired on window when a request can't reach the server; NetworkErrorBanner listens for it. */
export const NETWORK_ERROR_EVENT = "zenzoo:network-error";

/** A request that never got an answer - offline, server down, or blocked. Nothing was saved. */
export class NetworkError extends Error {
  constructor() {
    super(NETWORK_ERROR_MESSAGE);
    this.name = "NetworkError";
  }
}

/**
 * fetch, except a request that can't reach the server shows one readable message on screen
 * and throws a NetworkError instead of the browser's bare "Failed to fetch". Anything that
 * did get an answer (including 4xx/5xx) passes through untouched.
 */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const response = await send(input, init);
  if (!(await needsNegativeConfirmation(response)) || !(await confirmNegative?.())) return response;
  // The first attempt saved nothing, so sending it again with the confirmation is safe.
  const headers = new Headers(init?.headers);
  headers.set("X-Allow-Negative", "1");
  return send(input, { ...init, headers });
}

/** Must match the API's NEGATIVE_BALANCE_MESSAGE. */
const NEGATIVE_BALANCE_MESSAGE = "This will take the account below ₹0.";

let confirmNegative: (() => Promise<boolean>) | null = null;

/** NegativeBalanceDialog registers itself here, to ask the person before a payment is re-sent. */
export function setNegativeBalanceConfirm(ask: (() => Promise<boolean>) | null) {
  confirmNegative = ask;
}

async function needsNegativeConfirmation(response: Response): Promise<boolean> {
  if (response.ok) return false;
  try {
    const data = (await response.clone().json()) as { error?: string };
    return data.error === NEGATIVE_BALANCE_MESSAGE;
  } catch {
    return false;
  }
}

async function send(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (error) {
    // fetch rejects with a TypeError when the network fails; an AbortError is a deliberate cancel.
    if (error instanceof TypeError) {
      if (typeof window !== "undefined") window.dispatchEvent(new Event(NETWORK_ERROR_EVENT));
      throw new NetworkError();
    }
    throw error;
  }
}
