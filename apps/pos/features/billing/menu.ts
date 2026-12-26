// What the till can ring up, built from the shared catalogue (features/catalogue). Items that are
// switched off in the catalogue stay in the list, last and marked disabled, so the cashier sees
// why they can't be sold. Items priced per order have no set price, so they are not on the grid.
import type { Paise } from "@zenzoo/pricing";
import { useMemo } from "react";
import type { Category, CatalogueItem } from "../catalogue/catalogueData";
import { getCatalogueState, useCatalogueState } from "../catalogue/catalogueStore";

export interface MenuVariant {
  id: string;
  name: string;
  price: Paise;
  /** The product's barcode, matched by a scan. */
  sku?: string;
  /** Switched off: shown in the picker, greyed, and can't be added. */
  disabled: boolean;
}

export interface MenuItem {
  id: string;
  name: string;
  price: Paise;
  /** Every variant, at least one. With more than one, the cashier picks in a popup. */
  variants: MenuVariant[];
  /** Switched off in the catalogue: shown last, greyed, and can't be added to a bill. */
  disabled: boolean;
}

export interface MenuCategory {
  id: string;
  name: string;
  items: MenuItem[];
}

function topLevelCategoryId(categories: Category[], categoryId: string): string {
  const row = categories.find((category) => category.id === categoryId);
  return row?.parentId ?? row?.id ?? "";
}

function toMenuItem(item: CatalogueItem): MenuItem | null {
  if (item.pricing !== "fixed" || item.price === undefined) return null;
  const variants: MenuVariant[] = (item.variants ?? []).map((v) => ({
    id: v.id,
    name: v.name,
    price: v.price,
    disabled: !v.enabled,
    ...(v.sku ? { sku: v.sku } : {}),
  }));
  // A bill line must name the variant sold, so an item with none can't be rung up.
  if (variants.length === 0) return null;
  return { id: item.id, name: item.name, price: item.price, variants, disabled: !item.enabled };
}

/** Enabled items first, disabled ones last; each keeps its own order. */
function enabledFirst(items: MenuItem[]): MenuItem[] {
  return [...items.filter((item) => !item.disabled), ...items.filter((item) => item.disabled)];
}

function build(items: CatalogueItem[], allCategories: Category[]) {
  const sellable = items.flatMap((item) => {
    const menuItem = toMenuItem(item);
    return menuItem
      ? [{ menuItem, topId: topLevelCategoryId(allCategories, item.categoryId) }]
      : [];
  });

  const categories: MenuCategory[] = allCategories
    .filter((category) => category.parentId === null)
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
  const { items, categories } = useCatalogueState();
  return useMemo(() => build(items, categories), [items, categories]);
}

/** The menu category an item is under, for the kitchen to filter by. Null if it has none. */
export function topCategoryOf(itemId: string): { id: string; name: string } | null {
  const { items, categories } = getCatalogueState();
  const item = items.find((candidate) => candidate.id === itemId);
  const topId = item ? topLevelCategoryId(categories, item.categoryId) : "";
  const top = categories.find((category) => category.id === topId);
  return top ? { id: top.id, name: top.name } : null;
}

/** One item by id, even if disabled (an open QR order may still hold it). */
export function findMenuItem(id: string): MenuItem | undefined {
  const item = getCatalogueState().items.find((candidate) => candidate.id === id);
  return item ? (toMenuItem(item) ?? undefined) : undefined;
}

export type ScanMatch =
  | { kind: "found"; item: MenuItem; variant: MenuVariant }
  | { kind: "off"; name: string }
  | { kind: "not_found" };

/** Scanners add spaces or control characters at the ends; codes match whatever their letter case. */
export function cleanCode(code: string): string {
  let out = "";
  for (const char of code) {
    const n = char.charCodeAt(0);
    if (n >= 0x20 && n !== 0x7f) out += char;
  }
  return out.trim().toUpperCase();
}

/**
 * The variant whose SKU is this barcode. Several variants may share one SKU by mistake: an enabled
 * one wins. An item or variant switched off is reported, so the cashier knows why nothing was added.
 */
export function matchCode(code: string, items: CatalogueItem[]): ScanMatch {
  const wanted = cleanCode(code);
  if (wanted === "") return { kind: "not_found" };
  let off: string | null = null;
  for (const catalogueItem of items) {
    if (!(catalogueItem.variants ?? []).some((v) => v.sku && cleanCode(v.sku) === wanted)) continue;
    const item = toMenuItem(catalogueItem);
    if (!item) continue;
    for (const variant of item.variants) {
      if (!variant.sku || cleanCode(variant.sku) !== wanted) continue;
      if (!item.disabled && !variant.disabled) return { kind: "found", item, variant };
      off ??= item.variants.length > 1 ? `${item.name} (${variant.name})` : item.name;
    }
  }
  return off ? { kind: "off", name: off } : { kind: "not_found" };
}

/** matchCode against the catalogue on this till. */
export function findByCode(code: string): ScanMatch {
  return matchCode(code, getCatalogueState().items);
}
