import { Prisma } from "@prisma/client";
import { addQuantities, subtractQuantity, toQuantity } from "../../shared/quantity";

export interface PurchaseBatchDto {
  quantity: number;
  receivedAt: string;
}

export interface PurchaseItemDto {
  id: string;
  variantId: string;
  /** "<product name> - <variant name>", so the frontend needs no second lookup per line. */
  name: string;
  sku: string | null;
  /** The variant's unit code, and whether its quantities may have decimals. */
  unit: string;
  unitAllowsDecimals: boolean;
  quantity: number;
  unitCost: string;
  discountAmount: string;
  taxAmount: string;
  lineTotal: string;
  /** Summed from inventory_batches, not stored - see receivePurchase. */
  receivedQuantity: number;
  pendingQuantity: number;
  /** One entry per delivery that touched this line - how the "Deliveries" log is reconstructed, grouped by receivedAt. */
  batches: PurchaseBatchDto[];
}

/** How far a purchase or bill has been paid. */
export type PaymentStatus = "pending" | "partly_paid" | "paid";

/** What is still to pay and the label for it. Paying more than the total still leaves 0 to pay. */
export function paymentOf(
  total: Prisma.Decimal,
  paid: Prisma.Decimal,
): { owedAmount: string; paymentStatus: PaymentStatus } {
  const owed = Prisma.Decimal.max(total.minus(paid), 0);
  return {
    owedAmount: owed.toString(),
    paymentStatus: owed.isZero() ? "paid" : paid.isZero() ? "pending" : "partly_paid",
  };
}

export interface PurchaseDto {
  id: string;
  storeId: string;
  supplierId: string;
  /** The vendor's name, so a screen needs no second lookup. */
  supplierName: string;
  referenceNumber: string | null;
  purchaseDate: string;
  status: "draft" | "ordered" | "received" | "cancelled";
  /**
   * Never stored - "received" only means receiving has started (see
   * docs/db-design.md). Computed every read by comparing each item's
   * receivedQuantity against its quantity. null unless status is "received".
   */
  fullyReceived: boolean | null;
  subtotalAmount: string;
  discountAmount: string;
  taxAmount: string;
  adjustmentAmount: string;
  totalAmount: string;
  /** What has been paid to the vendor so far. */
  paidAmount: string;
  /** What is still to pay; "0" on a draft or cancelled purchase, where nothing is owed. */
  owedAmount: string;
  /** null on a draft or cancelled purchase. */
  paymentStatus: PaymentStatus | null;
  receivedAt: string | null;
  items: PurchaseItemDto[];
}

interface PurchaseItemRow {
  id: string;
  variant_id: string;
  quantity: { toString(): string };
  unit_cost: { toString(): string };
  discount_amount: { toString(): string };
  tax_amount: { toString(): string };
  line_total: { toString(): string };
  variants: {
    name: string;
    sku: string | null;
    sellables: { name: string };
    units: { code: string; allow_decimals: boolean };
  };
  inventory_batches: { received_quantity: { toString(): string }; received_at: Date }[];
}

interface PurchaseRow {
  id: string;
  store_id: string;
  supplier_id: string;
  suppliers: { name: string };
  reference_number: string | null;
  purchase_date: Date;
  status: string;
  subtotal_amount: { toString(): string };
  discount_amount: { toString(): string };
  tax_amount: { toString(): string };
  adjustment_amount: { toString(): string };
  total_amount: Prisma.Decimal;
  paid_amount: Prisma.Decimal;
  received_at: Date | null;
  purchase_items: PurchaseItemRow[];
}

function toPurchaseItemDto(row: PurchaseItemRow): PurchaseItemDto {
  const receivedQuantity = addQuantities(
    ...row.inventory_batches.map((batch) => toQuantity(batch.received_quantity)),
  );
  const quantity = toQuantity(row.quantity);
  return {
    id: row.id,
    variantId: row.variant_id,
    name: `${row.variants.sellables.name} - ${row.variants.name}`,
    sku: row.variants.sku,
    unit: row.variants.units.code,
    unitAllowsDecimals: row.variants.units.allow_decimals,
    quantity,
    unitCost: row.unit_cost.toString(),
    discountAmount: row.discount_amount.toString(),
    taxAmount: row.tax_amount.toString(),
    lineTotal: row.line_total.toString(),
    receivedQuantity,
    pendingQuantity: Math.max(subtractQuantity(quantity, receivedQuantity), 0),
    batches: row.inventory_batches.map((batch) => ({
      quantity: toQuantity(batch.received_quantity),
      receivedAt: batch.received_at.toISOString(),
    })),
  };
}

export function toPurchaseDto(row: PurchaseRow): PurchaseDto {
  const items = row.purchase_items.map(toPurchaseItemDto);
  const status = row.status as PurchaseDto["status"];
  const payment =
    status === "ordered" || status === "received"
      ? paymentOf(row.total_amount, row.paid_amount)
      : { owedAmount: "0", paymentStatus: null };
  return {
    id: row.id,
    storeId: row.store_id,
    supplierId: row.supplier_id,
    supplierName: row.suppliers.name,
    referenceNumber: row.reference_number,
    purchaseDate: row.purchase_date.toISOString(),
    status,
    fullyReceived: status === "received" ? items.every((item) => item.pendingQuantity === 0) : null,
    subtotalAmount: row.subtotal_amount.toString(),
    discountAmount: row.discount_amount.toString(),
    taxAmount: row.tax_amount.toString(),
    adjustmentAmount: row.adjustment_amount.toString(),
    totalAmount: row.total_amount.toString(),
    paidAmount: row.paid_amount.toString(),
    ...payment,
    receivedAt: row.received_at?.toISOString() ?? null,
    items,
  };
}

export const PURCHASE_ITEM_SELECT = {
  id: true,
  variant_id: true,
  quantity: true,
  unit_cost: true,
  discount_amount: true,
  tax_amount: true,
  line_total: true,
  variants: {
    select: {
      name: true,
      sku: true,
      sellables: { select: { name: true } },
      units: { select: { code: true, allow_decimals: true } },
    },
  },
  inventory_batches: { select: { received_quantity: true, received_at: true } },
} as const;

export const PURCHASE_SELECT = {
  id: true,
  store_id: true,
  supplier_id: true,
  suppliers: { select: { name: true } },
  reference_number: true,
  purchase_date: true,
  status: true,
  subtotal_amount: true,
  discount_amount: true,
  tax_amount: true,
  adjustment_amount: true,
  total_amount: true,
  paid_amount: true,
  received_at: true,
  purchase_items: { select: PURCHASE_ITEM_SELECT },
} as const;
