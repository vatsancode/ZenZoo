import { useMemo } from "react";
import {
  CATEGORIES,
  categoryLabel,
  type CatalogueItem,
  type CatalogueItemInput,
} from "./catalogueData";
import { getCatalogueState, setCatalogueState, useCatalogueState } from "./catalogueStore";

let nextId = 100;

/** The catalogue the till sells from, and what can be imported into it. A-Z, like the admin. */
export function useCatalogue() {
  const { items, inventory } = useCatalogueState();

  const sorted = useMemo(() => [...items].sort((a, b) => a.name.localeCompare(b.name)), [items]);

  function addItem(input: CatalogueItemInput) {
    nextId += 1;
    setCatalogueState((current) => ({
      ...current,
      items: [
        ...current.items,
        {
          id: `i${nextId}`,
          name: input.name,
          categoryId: input.categoryId,
          kind: "made_to_order",
          pricing: input.pricing,
          ...(input.pricing === "fixed" ? { price: input.price } : {}),
          variantCount: 1,
          enabled: true,
        },
      ],
    }));
  }

  function editItem(id: string, input: CatalogueItemInput) {
    setCatalogueState((current) => ({
      ...current,
      items: current.items.map((item) => {
        if (item.id !== id) return item;
        const { price: _old, ...rest } = item;
        return {
          ...rest,
          name: input.name,
          categoryId: input.categoryId,
          pricing: input.pricing,
          ...(input.pricing === "fixed" ? { price: input.price } : {}),
        };
      }),
    }));
  }

  /** Switches an item on or off. Off hides it from online orders and disables it at the till. */
  function toggleItem(id: string, enabled: boolean) {
    setCatalogueState((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === id ? { ...item, enabled } : item)),
    }));
  }

  /** A made-to-order item is deleted; an imported product just goes back to inventory. */
  function removeItem(id: string) {
    const item = getCatalogueState().items.find((candidate) => candidate.id === id);
    if (!item) return;
    setCatalogueState((current) => ({
      items: current.items.filter((candidate) => candidate.id !== id),
      inventory:
        item.kind === "product"
          ? [
              ...current.inventory,
              {
                id: `inv-${item.id}`,
                name: item.name,
                categoryId: item.categoryId,
                price: item.price ?? null,
                variantCount: item.variantCount,
              },
            ]
          : current.inventory,
    }));
  }

  function importItems(ids: string[]) {
    const picked = getCatalogueState().inventory.filter((item) => ids.includes(item.id));
    setCatalogueState((current) => ({
      inventory: current.inventory.filter((item) => !ids.includes(item.id)),
      items: [
        ...current.items,
        ...picked.map(
          (item): CatalogueItem => ({
            id: `i-${item.id}`,
            name: item.name,
            categoryId: item.categoryId,
            kind: "product",
            pricing: "fixed",
            ...(item.price === null ? {} : { price: item.price }),
            variantCount: item.variantCount,
            enabled: true,
          }),
        ),
      ],
    }));
    return picked.length;
  }

  return {
    items: sorted,
    inventory,
    categories: CATEGORIES,
    categoryLabel: (id: string) => categoryLabel(id, CATEGORIES),
    addItem,
    editItem,
    toggleItem,
    removeItem,
    importItems,
  };
}

export type CatalogueHook = ReturnType<typeof useCatalogue>;
