import { publish, subscribe } from "../../events/bus";

const CHANGED = "kitchen.changed";

export interface KitchenStore {
  tenantId: string;
  storeId: string;
}

/** Tells the store's connected tablets to look again. Called only after the change is saved. */
export function kitchenChanged({ tenantId, storeId }: KitchenStore): void {
  publish<typeof CHANGED, KitchenStore>(CHANGED, { tenantId, storeId });
}

export function onKitchenChanged(handler: (store: KitchenStore) => void): () => void {
  return subscribe<typeof CHANGED, KitchenStore>(CHANGED, (event) => handler(event.payload));
}
