export interface CatalogueItemDto {
  id: string;
  name: string;
  /** product = counted stock; made_to_order = never counted itself (a service, later a recipe). */
  kind: "product" | "made_to_order";
  categoryId: string;
  categoryName: string;
  /** custom = price agreed per order at the till; only made-to-order items can be custom. */
  pricing: "fixed" | "custom";
  hsnCode: string | null;
  /** The first active variant's GST - for editing a made-to-order item, which has only one. */
  gstRate: string;
  gstIncluded: boolean;
  /** The first active variant's description - for editing a made-to-order item. Admin only. */
  description: string | null;
  /** Read-time projections over active variants - never stored, so they can't drift. */
  lowestPrice: string | null;
  variantCount: number;
  /** Switched on for sale. Off items stay listed (greyed) so they can be switched back on. */
  enabled: boolean;
}

export interface CatalogueSettingsDto {
  /** New products land in the catalogue on their own when this is on. */
  autoImport: boolean;
}

interface CatalogueRow {
  id: string;
  name: string;
  kind: string;
  category_id: string;
  pricing_mode: string;
  catalogue_enabled: boolean;
  hsn_code: string | null;
  categories: { name: string };
  variants: {
    base_price: { toString(): string };
    gst_rate: { toString(): string };
    gst_included: boolean;
    description: string | null;
  }[];
}

export function toCatalogueItemDto(row: CatalogueRow): CatalogueItemDto {
  const prices = row.variants.map((variant) => Number(variant.base_price.toString()));
  return {
    id: row.id,
    name: row.name,
    kind: row.kind === "made_to_order" ? "made_to_order" : "product",
    categoryId: row.category_id,
    categoryName: row.categories.name,
    pricing: row.pricing_mode === "custom" ? "custom" : "fixed",
    hsnCode: row.hsn_code,
    gstRate: row.variants[0]?.gst_rate.toString() ?? "0",
    gstIncluded: row.variants[0]?.gst_included ?? false,
    description: row.variants[0]?.description ?? null,
    lowestPrice: prices.length > 0 ? Math.min(...prices).toString() : null,
    variantCount: prices.length,
    enabled: row.catalogue_enabled,
  };
}

/** Only active variants count - a deactivated one can't be sold, so it shouldn't set the price. */
export const CATALOGUE_SELECT = {
  id: true,
  name: true,
  kind: true,
  category_id: true,
  pricing_mode: true,
  catalogue_enabled: true,
  hsn_code: true,
  categories: { select: { name: true } },
  variants: {
    where: { status: "active" },
    select: { base_price: true, gst_rate: true, gst_included: true, description: true },
    orderBy: { created_at: "asc" },
  },
} as const;
