import { useSyncExternalStore } from "react";
import {
  SEED_INVENTORY,
  SEED_ITEMS,
  type CatalogueItem,
  type InventoryItem,
} from "./catalogueData";

// One shared copy of the catalogue, so a change made on the Catalogue screen shows up in Billing
// straight away (both screens stay open). UI-stage mock: replaced by the local database that sync keeps.

export interface CatalogueState {
  items: CatalogueItem[];
  inventory: InventoryItem[];
}

let state: CatalogueState = { items: SEED_ITEMS, inventory: SEED_INVENTORY };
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
