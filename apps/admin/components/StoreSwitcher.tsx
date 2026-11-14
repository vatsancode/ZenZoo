"use client";

import { Select } from "@zenzoo/ui-web";
import { useEffect, useState } from "react";
import { ensureStoreId, listMyStores, setCurrentStoreId, type Store } from "../lib/storeContext";

/**
 * Sits under the ZenZoo name, so every screen shows which store it is working in. With only one
 * store it shows the name but can't be changed. Screens read the chosen store once when they
 * load, so picking another one reloads the page (or runs `onChange`, for a caller that
 * refreshes itself).
 */
export default function StoreSwitcher({ onChange }: { onChange?: (storeId: string) => void }) {
  const [stores, setStores] = useState<Store[]>([]);
  const [storeId, setStoreId] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [list, current] = await Promise.all([listMyStores(), ensureStoreId()]);
        setStores(list);
        setStoreId(current);
      } catch {
        // No stores to pick from (or not signed in yet): the switcher just stays hidden.
      }
    })();
  }, []);

  if (stores.length === 0) return null;

  return (
    <Select
      aria-label="Current store"
      options={stores.map((store) => ({ value: store.id, label: store.name }))}
      value={storeId ?? ""}
      searchable={stores.length > 8}
      disabled={stores.length === 1}
      style={{ width: "100%" }}
      onChange={(id) => {
        if (id === storeId) return;
        setCurrentStoreId(id);
        setStoreId(id);
        if (onChange) onChange(id);
        else window.location.reload();
      }}
    />
  );
}
