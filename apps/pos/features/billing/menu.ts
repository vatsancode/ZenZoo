// What the till can ring up, built from the shared catalogue (features/catalogue). Items that are
// switched off in the catalogue stay in the list, last and marked disabled, so the cashier sees
// why they can't be sold. Items priced per order have no set price, so they are not on the grid.
import type { Paise } from "@zenzoo/pricing";
import { useMemo } from "react";
import { CATEGORIES, type CatalogueItem } from "../catalogue/catalogueData";
import { getCatalogueState, useCatalogueState } from "../catalogue/catalogueStore";

export interface MenuItem {
  id: string;
  name: string;
  price: Paise;
  /** Switched off in the catalogue: shown last, greyed, and can't be added to a bill. */
  disabled: boolean;
}

export interface MenuCategory {
  id: string;
  name: string;
  items: MenuItem[];
}

function topLevelCategoryId(categoryId: string): string {
  const row = CATEGORIES.find((category) => category.id === categoryId);
  return row?.parentId ?? row?.id ?? "";
}

function toMenuItem(item: CatalogueItem): MenuItem | null {
  if (item.pricing !== "fixed" || item.price === undefined) return null;
  return { id: item.id, name: item.name, price: item.price, disabled: !item.enabled };
}

/** Enabled items first, disabled ones last; each keeps its own order. */
function enabledFirst(items: MenuItem[]): MenuItem[] {
  return [...items.filter((item) => !item.disabled), ...items.filter((item) => item.disabled)];
}

function build(items: CatalogueItem[]) {
  const sellable = items.flatMap((item) => {
    const menuItem = toMenuItem(item);
    return menuItem ? [{ menuItem, topId: topLevelCategoryId(item.categoryId) }] : [];
  });

  const categories: MenuCategory[] = CATEGORIES.filter((category) => category.parentId === null)
    .map((category) => ({
      id: category.id,
      name: category.name,
      items: enabledFirst(
        sellable.filter((entry) => entry.topId === category.id).map((entry) => entry.menuItem),
      ),
    }))
    .filter((category) => category.items.length > 0);

  return { categories, all: enabledFirst(sellable.map((entry) => entry.menuItem)) };
}

/** The menu for the billing grid. Re-renders when the catalogue changes. */
export function useMenu() {
  const { items } = useCatalogueState();
  return useMemo(() => build(items), [items]);
}

/** One item by id, even if disabled (an open QR order may still hold it). */
export function findMenuItem(id: string): MenuItem | undefined {
  const item = getCatalogueState().items.find((candidate) => candidate.id === id);
  return item ? (toMenuItem(item) ?? undefined) : undefined;
}
