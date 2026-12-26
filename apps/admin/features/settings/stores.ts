import {
  DEFAULT_BILL_PAPER,
  EMPTY_STORE_DETAILS,
  cleanStoreDetails,
  type BillPaper,
  type GstDetails,
  type StoreDetails,
} from "@zenzoo/pricing";
import { apiFetch } from "../../lib/apiFetch";
import { redirectToSignInIfUnauthorized } from "../../lib/auth";
import { clearStoresCache } from "../../lib/storeContext";
import { NAME_MAX, cleanName } from "../../lib/text";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** A kind of store the shop can pick when it adds one. The list comes from the server. */
export interface StoreType {
  code: string;
  name: string;
}

export interface ManagedStore {
  id: string;
  name: string;
  code: string;
  /** The store type's code. */
  type: string;
  /** The store type as the person reads it. */
  typeName: string;
  status: "active" | "disabled";
  /** Address, phone and email; every part empty for a store made before they were asked for. */
  details: StoreDetails;
  gst: GstDetails;
  /** The paper its admin bills print on. */
  billPaper: BillPaper;
  /** Whether its tills can send orders to a kitchen screen. */
  kitchenEnabled: boolean;
}

export interface NewStore {
  name: string;
  code: string;
  type: string;
  details: StoreDetails;
}

interface StoreResponse {
  id: string;
  name: string;
  code: string;
  type: string;
  typeName: string;
  /** "active", or "suspended" for a store that has been turned off. */
  status: string;
  details?: StoreDetails;
  /** Missing from the reply to creating a store: a new one has no GST. */
  gst?: GstDetails;
  billPaper?: BillPaper;
  /** Missing from the reply to creating a store: a new one has it off. */
  kitchenEnabled?: boolean;
}

function toManaged(store: StoreResponse): ManagedStore {
  return {
    id: store.id,
    name: store.name,
    code: store.code,
    type: store.type,
    typeName: store.typeName,
    status: store.status === "active" ? "active" : "disabled",
    details: store.details ?? EMPTY_STORE_DETAILS,
    gst: store.gst ?? {
      enabled: false,
      gstin: "",
      businessName: "",
      address: "",
      addressSame: true,
    },
    billPaper: store.billPaper ?? DEFAULT_BILL_PAPER,
    kitchenEnabled: store.kitchenEnabled ?? false,
  };
}

/** A problem the person can fix, worded to be shown as it is. */
export class StoreInputError extends Error {}

async function parseError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? "Something went wrong.";
  } catch {
    return "Something went wrong.";
  }
}

/** Every store you can reach, turned off ones included, oldest first. The first is the "main" store. */
export async function listStores(): Promise<ManagedStore[]> {
  const response = await apiFetch(`${API_URL}/stores?include=all`, { credentials: "include" });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new Error("Couldn't load stores.");
  }
  const data = (await response.json()) as { stores: StoreResponse[] };
  return data.stores.map(toManaged);
}

/** The kinds of store that can be chosen when adding one. */
export async function listStoreTypes(): Promise<StoreType[]> {
  const response = await apiFetch(`${API_URL}/store-types`, { credentials: "include" });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new Error("Couldn't load store types.");
  }
  const data = (await response.json()) as { types: StoreType[] };
  return data.types;
}

/** Adds a store - requires "settings:edit". Returns the new store, or a sentence saying what to fix. */
export async function createStore(input: NewStore): Promise<ManagedStore | string> {
  const name = cleanName(input.name);
  if (!name) return "Enter the store's name.";
  if (name.length > NAME_MAX) return `Keep the name to ${NAME_MAX} characters.`;
  if (!input.type) return "Choose a store type.";

  const response = await apiFetch(`${API_URL}/stores`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      name,
      code: input.code.trim().toLowerCase(),
      type: input.type,
      ...cleanStoreDetails(input.details),
    }),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    return await parseError(response);
  }
  clearStoresCache();
  return toManaged((await response.json()) as StoreResponse);
}

/**
 * Saves a store's name, address, phone, email and bill paper. Returns what was saved. Throws a StoreInputError
 * with a plain sentence when it can't.
 */
export async function updateStore(
  store: ManagedStore,
  rawName: string,
  rawDetails: StoreDetails,
  billPaper: BillPaper,
): Promise<{ name: string; details: StoreDetails; billPaper: BillPaper }> {
  const name = cleanName(rawName);
  if (!name) throw new StoreInputError("Enter the store's name.");
  if (name.length > NAME_MAX) throw new StoreInputError(`Keep the name to ${NAME_MAX} characters.`);

  const response = await apiFetch(`${API_URL}/stores/${store.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ name, ...cleanStoreDetails(rawDetails), billPaper }),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new StoreInputError(await parseError(response));
  }
  clearStoresCache();
  return (await response.json()) as {
    name: string;
    details: StoreDetails;
    billPaper: BillPaper;
  };
}

/** Turns a store off or back on. Throws a StoreInputError with a plain sentence when it can't. */
export async function setStoreStatus(
  store: ManagedStore,
  status: ManagedStore["status"],
): Promise<void> {
  const response = await apiFetch(`${API_URL}/stores/${store.id}/status`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    // The server's word for "disabled" is "suspended".
    body: JSON.stringify({ status: status === "active" ? "active" : "suspended" }),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new StoreInputError(await parseError(response));
  }
  clearStoresCache();
}

/** Saves a store's GST details. Throws a StoreInputError with a plain sentence when it can't. */
export async function saveStoreGst(store: ManagedStore, gst: GstDetails): Promise<void> {
  const response = await apiFetch(`${API_URL}/stores/${store.id}/gst`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(gst),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new StoreInputError(await parseError(response));
  }
}

/** Lets a store's tills send orders to a kitchen screen, or stops it - requires "settings:edit". */
export async function setStoreKitchen(store: ManagedStore, enabled: boolean): Promise<void> {
  const response = await apiFetch(`${API_URL}/stores/${store.id}/kitchen`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ enabled }),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new StoreInputError(await parseError(response));
  }
  clearStoresCache();
}
