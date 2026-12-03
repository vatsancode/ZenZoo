import { useSyncExternalStore } from "react";
import type { Category, CatalogueItem, InventoryItem } from "./catalogueData";

// One shared copy of the catalogue in memory, so a change made on the Catalogue screen shows up in
// Billing straight away (both screens stay open). The real copy lives in the tablet's database
// (services/catalogue); the sync worker and the on/off switch refresh this one from it.
// `inventory` (products not yet in the catalogue) is still the UI-stage mock: always empty for now.

export interface CatalogueState {
  items: CatalogueItem[];
  inventory: InventoryItem[];
  categories: Category[];
  /** ISO time the till last finished a pull from the server; null until the first one. */
  lastSyncedAt: string | null;
}

let state: CatalogueState = { items: [], inventory: [], categories: [], lastSyncedAt: null };
const listeners = new Set<() => void>();

export function getCatalogueState(): CatalogueState {
  return state;
}

export function setCatalogueState(update: (current: CatalogueState) => CatalogueState) {
  state = update(state);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useCatalogueState(): CatalogueState {
  return useSyncExternalStore(subscribe, getCatalogueState, getCatalogueState);
}
