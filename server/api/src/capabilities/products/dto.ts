export interface VariantDto {
  id: string;
  name: string;
  sku: string | null;
  basePrice: string;
  /** Percent, e.g. "5" or "12.5". */
  gstRate: string;
  gstIncluded: boolean;
  /** Admin only, never sent to the till. Null when there is none. */
  description: string | null;
  unitId: string;
  /** The unit's code, resolved via the real join - for display, never typed freely. */
  unit: string;
  /** The unit's own rule: whether its quantities may have decimals (kg, L). */
  unitAllowsDecimals: boolean;
  status: "active" | "deactivated";
}

export interface ProductDto {
  id: string;
  storeId: string;
  name: string;
  categoryId: string | null;
  hsnCode: string | null;
  status: "active" | "archived";
  variants: VariantDto[];
  /** Read-time projections - never stored, so they can't drift from the variant rows. */
  lowestPrice: string | null;
  variantCount: number;
}

interface VariantRow {
  id: string;
  name: string;
  sku: string | null;
  base_price: { toString(): string };
  gst_rate: { toString(): string };
  gst_included: boolean;
  description: string | null;
  unit_id: string;
  units: { code: string; allow_decimals: boolean };
  status: string;
}

interface SellableRow {
  id: string;
  store_id: string;
  name: string;
  category_id: string | null;
  hsn_code: string | null;
  status: string;
  variants: VariantRow[];
}

export function toVariantDto(row: VariantRow): VariantDto {
  return {
    id: row.id,
    name: row.name,
    sku: row.sku,
    basePrice: row.base_price.toString(),
    gstRate: row.gst_rate.toString(),
    gstIncluded: row.gst_included,
    description: row.description,
    unitId: row.unit_id,
    unit: row.units.code,
    unitAllowsDecimals: row.units.allow_decimals,
    status: row.status === "active" ? "active" : "deactivated",
  };
}

export function toProductDto(row: SellableRow): ProductDto {
  const variants = row.variants.map(toVariantDto);
  const activePrices = variants
    .filter((variant) => variant.status === "active")
    .map((variant) => Number(variant.basePrice));
  return {
    id: row.id,
    storeId: row.store_id,
    name: row.name,
    categoryId: row.category_id,
    hsnCode: row.hsn_code,
    status: row.status === "active" ? "active" : "archived",
    variants,
    lowestPrice: activePrices.length > 0 ? Math.min(...activePrices).toString() : null,
    variantCount: variants.length,
  };
}

export const VARIANT_SELECT = {
  id: true,
  name: true,
  sku: true,
  base_price: true,
  gst_rate: true,
  gst_included: true,
  description: true,
  unit_id: true,
  units: { select: { code: true, allow_decimals: true } },
  status: true,
} as const;

export const PRODUCT_SELECT = {
  id: true,
  store_id: true,
  name: true,
  category_id: true,
  hsn_code: true,
  status: true,
  variants: { select: VARIANT_SELECT, orderBy: { created_at: "asc" } },
} as const;
