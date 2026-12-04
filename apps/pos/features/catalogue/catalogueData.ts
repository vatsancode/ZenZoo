import type { Paise } from "@zenzoo/pricing";

// UI-stage mock with the same shapes as the admin's catalogue (apps/admin/lib/catalogue-items.ts).
// Replaced by the catalogue pulled onto the till by sync.

/** How an item is priced: one set price, or a price agreed for each order. */
export type PricingMode = "fixed" | "custom";

/** product = an inventory product made sellable; made_to_order = never counted as stock. */
export type CatalogueKind = "product" | "made_to_order";

/** One size / flavour / pack of a product, with its own price. */
export interface CatalogueVariant {
  id: string;
  name: string;
  price: Paise;
  enabled: boolean;
  /** The product's barcode, matched by a scan. */
  sku?: string;
}

export interface CatalogueItem {
  id: string;
  name: string;
  categoryId: string;
  kind: CatalogueKind;
  pricing: PricingMode;
  /** The set price - for a product, its lowest active variant price. */
  price?: Paise;
  variantCount: number;
  /** Every variant of the item (on or off), A-Z by price. Empty for the mock items. */
  variants?: CatalogueVariant[];
  /**
   * Switched on = sold at the till and shown in online orders. Switched off = hidden from online
   * orders, and listed last (greyed, marked Disabled) at the till so it can't be rung up.
   */
  enabled: boolean;
}

/** The made-to-order form. Products aren't edited here - their name and price live in Stocks. */
export interface CatalogueItemInput {
  name: string;
  categoryId: string;
  pricing: PricingMode;
  price: Paise;
}

/** An inventory product not yet in the catalogue - what "Import from inventory" offers. */
export interface InventoryItem {
  id: string;
  name: string;
  categoryId: string;
  price: Paise | null;
  variantCount: number;
}

export interface Category {
  id: string;
  name: string;
  parentId: string | null;
}

export const KIND_LABEL: Record<CatalogueKind, string> = {
  made_to_order: "Made to order",
  product: "From inventory",
};

export const CATEGORIES: Category[] = [
  { id: "cat-hot", name: "Hot drinks", parentId: null },
  { id: "cat-cold", name: "Cold drinks", parentId: null },
  { id: "cat-snacks", name: "Snacks", parentId: null },
  { id: "cat-meals", name: "Meals", parentId: null },
  { id: "cat-dessert", name: "Desserts", parentId: null },
  { id: "cat-pack", name: "Packaged", parentId: null },
  { id: "cat-pack-drinks", name: "Drinks", parentId: "cat-pack" },
  { id: "cat-pack-snacks", name: "Snacks", parentId: "cat-pack" },
];

/** "Packaged › Drinks" for a subcategory, so two "Snacks" under different parents stay apart. */
export function categoryLabel(id: string, categories: Category[] = CATEGORIES): string {
  const row = categories.find((category) => category.id === id);
  if (!row) return "";
  const parent = row.parentId ? categories.find((other) => other.id === row.parentId) : undefined;
  return parent ? `${parent.name} › ${row.name}` : row.name;
}

function item(
  id: string,
  name: string,
  categoryId: string,
  price: Paise,
  kind: CatalogueKind = "made_to_order",
  variantCount = 1,
): CatalogueItem {
  return { id, name, categoryId, kind, pricing: "fixed", price, variantCount, enabled: true };
}

// The ids match the QR orders' items (features/billing/qrOrders.ts).
export const SEED_ITEMS: CatalogueItem[] = [
  item("h1", "Masala Chai", "cat-hot", 2000),
  item("h2", "Filter Coffee", "cat-hot", 3000),
  item("h3", "Cappuccino", "cat-hot", 14000),
  item("h4", "Latte", "cat-hot", 15000),
  item("h5", "Green Tea", "cat-hot", 9000),
  item("h6", "Hot Chocolate", "cat-hot", 16000),
  item("c1", "Iced Coffee", "cat-cold", 16000),
  item("c2", "Lemon Soda", "cat-cold", 6000),
  item("c3", "Cold Coffee", "cat-cold", 17000),
  item("c4", "Mango Lassi", "cat-cold", 9000),
  item("c5", "Fresh Lime", "cat-cold", 5000),
  item("s1", "Samosa", "cat-snacks", 2000),
  item("s2", "Veg Puff", "cat-snacks", 3000),
  item("s3", "French Fries", "cat-snacks", 12000),
  item("s4", "Paneer Sandwich", "cat-snacks", 14000),
  item("s5", "Bun Maska", "cat-snacks", 6000),
  item("s6", "Vada Pav", "cat-snacks", 3500),
  item("m1", "Veg Biryani", "cat-meals", 18000),
  item("m2", "Masala Dosa", "cat-meals", 12000),
  item("m3", "Chole Bhature", "cat-meals", 15000),
  item("m4", "Thali", "cat-meals", 22000),
  item("d1", "Brownie", "cat-dessert", 12000),
  item("d2", "Gulab Jamun", "cat-dessert", 8000),
  item("d3", "Ice Cream Scoop", "cat-dessert", 7000),
  // Priced per order, so they are not rung up from the grid.
  {
    id: "x1",
    name: "Custom birthday cake",
    categoryId: "cat-dessert",
    kind: "made_to_order",
    pricing: "custom",
    variantCount: 1,
    enabled: true,
  },
  {
    id: "x2",
    name: "Party snack platter",
    categoryId: "cat-snacks",
    kind: "made_to_order",
    pricing: "custom",
    variantCount: 1,
    enabled: true,
  },
  item("p1", "Packaged water 1L", "cat-pack-drinks", 2000, "product"),
  item("p2", "Cola can", "cat-pack-drinks", 4000, "product", 2),
  item("p3", "Potato chips", "cat-pack-snacks", 2000, "product", 3),
];

export const SEED_INVENTORY: InventoryItem[] = [
  { id: "inv1", name: "Orange juice 200ml", categoryId: "cat-pack-drinks", price: 3000, variantCount: 1 },
  { id: "inv2", name: "Biscuit pack", categoryId: "cat-pack-snacks", price: 1000, variantCount: 2 },
  { id: "inv3", name: "Chocolate bar", categoryId: "cat-pack-snacks", price: 5000, variantCount: 1 },
  { id: "inv4", name: "Energy drink", categoryId: "cat-pack-drinks", price: null, variantCount: 1 },
];
