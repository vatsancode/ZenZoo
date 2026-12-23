import { redirectToSignInIfUnauthorized } from "./auth";
import { ensureStoreId } from "./storeContext";
import { apiFetch } from "./apiFetch";
import { learnUnit } from "./unitRules";
import type { RealProduct } from "./realProducts";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export interface RealBatch {
  id: string;
  barcode: string;
  receivedQuantity: number;
  availableQuantity: number;
  unitCost: string;
  receivedAt: string;
}

async function get<T>(path: string): Promise<T> {
  const response = await apiFetch(`${API_URL}${path}`, { credentials: "include" });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new Error("Couldn't load stock data.");
  }
  return (await response.json()) as T;
}

async function parseError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? "Something went wrong.";
  } catch {
    return "Something went wrong.";
  }
}

export interface RecordMovementInput {
  /** An existing batch, or null to start a brand-new one - only valid for "add". */
  batchId: string | null;
  action: "add" | "remove" | "count";
  /** How many to add/remove, or - for "count" - how many there actually are right now. */
  quantity: number;
  /** Cost per unit for a brand-new batch. Required when batchId is null. */
  unitCost?: number;
  note?: string;
}

/** One item's stock figures, worked out batch by batch on the server. Money is in rupees. */
export interface VariantStockSummary {
  onHand: number;
  /** Each batch's units left × that batch's cost, added up. */
  valueAtCost: number;
  /** valueAtCost ÷ onHand; null with nothing in stock. */
  averageCost: number | null;
  /** What the newest stock that came in cost per unit; null if none. */
  latestCost: number | null;
  lastPurchasedOn: string | null;
  lastSoldOn: string | null;
}

export async function getVariantStockSummary(variantId: string): Promise<VariantStockSummary> {
  const data = await get<{
    onHand: number;
    valueAtCost: string;
    averageCost: string | null;
    latestCost: string | null;
    lastPurchasedOn: string | null;
    lastSoldOn: string | null;
  }>(`/variants/${encodeURIComponent(variantId)}/stock`);
  return {
    ...data,
    valueAtCost: Number(data.valueAtCost),
    averageCost: data.averageCost === null ? null : Number(data.averageCost),
    latestCost: data.latestCost === null ? null : Number(data.latestCost),
  };
}

/** Batches still holding stock for one variant, oldest first. */
export async function listInventoryBatches(variantId: string): Promise<RealBatch[]> {
  return get<RealBatch[]>(`/variants/${variantId}/batches`);
}

/** Records a real, by-hand stock change for one variant - requires "stocks:edit". Returns null on success, or an error message. */
export async function recordMovement(
  variantId: string,
  input: RecordMovementInput,
): Promise<string | null> {
  const response = await apiFetch(`${API_URL}/variants/${variantId}/movements`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    return await parseError(response);
  }
  return null;
}

/** A product in the stock list, with its stock worked out on the server. */
export interface StockRow extends RealProduct {
  /** Units on hand across the product's variants. */
  onHand: number;
  stockStatus: "in_stock" | "out_of_stock";
  /** Units on hand per variant id. */
  variantStock: Record<string, number>;
}

export interface StockPage {
  items: StockRow[];
  /** How many products match, across every page. */
  total: number;
  /** The page the server sent (asking past the end gets the last one). */
  page: number;
  pageSize: number;
}

/** One page of the store's stock list, by product name - requires "stocks:view". docs/stock-chunks.md, chunk 6. */
export async function listStockPage(
  query: string,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<StockPage> {
  const params = new URLSearchParams({
    storeId: await ensureStoreId(),
    page: String(page),
    pageSize: String(pageSize),
  });
  if (query.trim()) params.set("q", query.trim());
  const response = await apiFetch(`${API_URL}/stock/list?${params}`, {
    credentials: "include",
    signal,
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new Error(await parseError(response));
  }
  const data = (await response.json()) as StockPage;
  for (const variant of data.items.flatMap((product) => product.variants)) {
    learnUnit(variant.unit, variant.unitAllowsDecimals);
  }
  return data;
}

/**
 * One product with its variants' stock - what a product's stock and variants pages need. Null when
 * there is no such product (or it belongs to a shop this user can't see). docs/stock-chunks.md, chunk 7.
 */
export async function getProductStock(productId: string): Promise<StockRow | null> {
  const response = await apiFetch(`${API_URL}/stock/products/${encodeURIComponent(productId)}`, {
    credentials: "include",
  });
  if (response.status === 400 || response.status === 403 || response.status === 404) return null;
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new Error(await parseError(response));
  }
  const data = (await response.json()) as StockRow;
  for (const variant of data.variants) learnUnit(variant.unit, variant.unitAllowsDecimals);
  return data;
}

export type MovementKind = "sold" | "returned" | "purchased" | "opening" | "removed" | "added";

export interface MovementRow {
  id: string;
  movementType: string;
  kind: MovementKind;
  /** Signed decimal text: stock out is negative. */
  quantity: string;
  unitCost: string;
  /** Signed, 2 decimals. */
  costValue: string;
  batchId: string;
  referenceType: string | null;
  reason: string | null;
  occurredAt: string;
}

export interface StockMovementsPage {
  items: MovementRow[];
  total: number;
  page: number;
  pageSize: number;
  /** Over the whole history, exact decimal text. */
  totals: { purchased: string; opening: string; sold: string; removed: string; added: string };
}

/** One page of a variant's movements, newest first, with totals over all of them. docs/stock-chunks.md, chunk 8. */
export async function listStockMovementsPage(
  variantId: string,
  kind: MovementKind | null,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<StockMovementsPage> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (kind) params.set("kind", kind);
  const response = await apiFetch(
    `${API_URL}/variants/${encodeURIComponent(variantId)}/movements/page?${params}`,
    { credentials: "include", signal },
  );
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new Error(await parseError(response));
  }
  return (await response.json()) as StockMovementsPage;
}
