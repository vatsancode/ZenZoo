import { redirectToSignInIfUnauthorized } from "./auth";
import { apiFetch } from "./apiFetch";
import { ensureStoreId } from "./storeContext";

// Till sales that need attention (server: capabilities/sales/attention.ts, docs/pos-step-e-logic.md).

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export interface SaleFlag {
  id: string;
  kind: string;
  /** What the server noted, e.g. { items: [{ name, tillPrice, serverPrice }] }. Money in paise. */
  details: unknown;
  createdAt: string;
}

export interface FlaggedSale {
  saleId: string;
  number: string | null;
  printedNumber: string | null;
  soldAt: string;
  total: string;
  status: "completed" | "voided" | "draft";
  tillName: string | null;
  flags: SaleFlag[];
}

export interface HeldSale {
  id: string;
  tillName: string;
  receiptNumber: string | null;
  soldAt: string | null;
  total: string | null;
  reason: string;
  receivedAt: string;
  /** missing: the store has no such item; one must be chosen or created to stand in. */
  lines: {
    variantId: string;
    name: string;
    quantity: number;
    unitPrice: string;
    missing: boolean;
  }[];
  /** missing: not a method of this store, or it has no account the store can use. */
  payments: { methodId: string; name: string; amount: string; missing: boolean }[];
}

/** What a held sale's missing item or payment method can be swapped for. */
export interface HeldSaleChoices {
  items: { variantId: string; name: string; price: string; unit: string }[];
  methods: { id: string; name: string; accountName: string | null }[];
}

/** A stand-in: the till's id (from) and the store's own item or method to use instead (to). */
export interface Swap {
  from: string;
  to: string;
}

export interface OwedStock {
  shortfallId: string;
  saleId: string;
  saleNumber: string | null;
  itemName: string;
  unit: string;
  owed: number;
  since: string;
}

export interface SaleAttention {
  flagged: FlaggedSale[];
  held: HeldSale[];
  owed: OwedStock[];
}

export interface AttentionCount {
  flagged: number;
  held: number;
  owed: number;
}

async function parseError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? "Something went wrong.";
  } catch {
    return "Something went wrong.";
  }
}

async function read<T>(path: string): Promise<T> {
  const storeId = await ensureStoreId();
  const join = path.includes("?") ? "&" : "?";
  const response = await apiFetch(
    `${API_URL}${path}${join}storeId=${encodeURIComponent(storeId)}`,
    {
      credentials: "include",
    },
  );
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new Error(await parseError(response));
  }
  return (await response.json()) as T;
}

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function act<T>(path: string, body: unknown = {}): Promise<ActionResult<T>> {
  const storeId = await ensureStoreId();
  let response: Response;
  try {
    response = await apiFetch(`${API_URL}${path}?storeId=${encodeURIComponent(storeId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: "Couldn't reach the server. Check the connection and try again." };
  }
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    return { ok: false, error: await parseError(response) };
  }
  return { ok: true, data: (await response.json()) as T };
}

/** Everything that needs attention in the current store - requires "sales:view". */
export function getSaleAttention(): Promise<SaleAttention> {
  return read<SaleAttention>("/sales/attention");
}

/** How many sales, held sales and owed lines need attention - requires "sales:view". */
export function getAttentionCount(): Promise<AttentionCount> {
  return read<AttentionCount>("/sales/attention/count");
}

/** Marks one flag as checked - requires "sales:edit". The sale itself doesn't change. */
export function checkSaleFlag(flagId: string, note?: string) {
  return act<{ id: string; alreadyChecked: boolean }>(
    `/sales/flags/${encodeURIComponent(flagId)}/check`,
    { note },
  );
}

export interface RetryResult {
  outcome: "saved" | "held" | "rejected" | "retry" | "already_resolved";
  saleNumber?: string;
  flags?: string[];
  reason?: string;
}

/**
 * Runs a held sale through the server's checks again, with any stand-ins chosen for its missing
 * items and payment methods - requires "sales:edit". The till's own copy is never changed.
 */
export function retryHeldSale(id: string, swaps: { items?: Swap[]; methods?: Swap[] } = {}) {
  return act<RetryResult>(`/held-sales/${encodeURIComponent(id)}/retry`, swaps);
}

/** The store's items and payment methods a held sale can use instead - requires "sales:edit". */
export function getHeldSaleChoices(): Promise<HeldSaleChoices> {
  return read<HeldSaleChoices>("/held-sales/choices");
}

/** Closes a held sale that was dealt with another way - requires "sales:edit". */
export function settleHeldSale(id: string, note: string) {
  return act<{ id: string; alreadyResolved: boolean }>(
    `/held-sales/${encodeURIComponent(id)}/settle`,
    { note },
  );
}

/** Units of one item still owed to till sales - requires "stocks:view". */
export async function getVariantOwed(variantId: string): Promise<number> {
  const response = await apiFetch(`${API_URL}/variants/${encodeURIComponent(variantId)}/owed`, {
    credentials: "include",
  });
  if (!response.ok) return 0;
  return ((await response.json()) as { owed: number }).owed;
}
