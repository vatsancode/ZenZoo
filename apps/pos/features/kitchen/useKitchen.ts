import { useSyncExternalStore } from "react";
import {
  kitchenState,
  subscribeKitchen,
  type KitchenState,
} from "../../services/kitchen/kitchenStore";

/** This till's kitchen orders, kept up to date. */
export function useKitchen(): KitchenState {
  return useSyncExternalStore(subscribeKitchen, kitchenState, kitchenState);
}
