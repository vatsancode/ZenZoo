import { useMemo } from "react";
import { refreshCatalogueState, switchItemLocally } from "../../services/catalogue/catalogueRepo";
import { syncCatalogue } from "../../services/sync/catalogueSync";
import { categoryLabel } from "./catalogueData";
import { setCatalogueState, useCatalogueState } from "./catalogueStore";

/** The catalogue the till sells from (pulled from Admin), A-Z. The only change made here is on/off. */
export function useCatalogue() {
  const { items, categories, lastSyncedAt } = useCatalogueState();

  const sorted = useMemo(() => [...items].sort((a, b) => a.name.localeCompare(b.name)), [items]);

  /**
   * Switches an item on or off. Off hides it from online orders and disables it at the till. The
   * switch shows at once (saved on the till), then goes to the server in the background; offline it
   * waits in the queue and goes when the connection is back.
   */
  function toggleItem(id: string, enabled: boolean) {
    setCatalogueState((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === id ? { ...item, enabled } : item)),
    }));
    void switchItemLocally(id, enabled)
      .then(() => syncCatalogue())
      .catch((error) => {
        // The tablet's own database refused the write: show what is really saved, not the guess.
        console.error("[catalogue] could not save the on/off switch:", error);
        void refreshCatalogueState().catch(() => undefined);
      });
  }

  return {
    items: sorted,
    categories,
    lastSyncedAt,
    categoryLabel: (id: string) => categoryLabel(id, categories),
    toggleItem,
  };
}

export type CatalogueHook = ReturnType<typeof useCatalogue>;
