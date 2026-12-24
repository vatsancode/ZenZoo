import { returnTaxes, toPaise } from "@zenzoo/pricing";
import { addQuantities, toQuantity } from "../../shared/quantity";
import { lineCost, returnedByBatch } from "./lineCost";

export interface SaleLineDto {
  id: string;
  variantId: string;
  /** The catalogue item (sellable) this variant belongs to. */
  productId: string;
  productName: string;
  variantName: string;
  categoryName: string;
  sku: string | null;
  unit: string;
  unitAllowsDecimals: boolean;
  /** A made-to-order item (a service) rather than counted stock. */
  service: boolean;
  quantity: number;
  unitPrice: string;
  /** The line's own discount as typed ("10%" or "Rs 50"), when it had one. */
  lineDiscountType: "amount" | "percent" | null;
  lineDiscountValue: string | null;
  /** Everything taken off this line: its own discount plus its share of the bill discount. */
  discount: string;
  billShare: string;
  /** What the customer paid for the line. */
  lineTotal: string;
  /** What the units sold cost to buy, from the batches they came out of. "0.00" for a service. */
  cost: string;
  /** The part of `cost` that came back with returned units, at the cost of the batches they were sold from. */
  returnedCost: string;
  /** How many units the customer has brought back, across completed returns. */
  returned: number;
  /** GST on the line as sold: its rate, whether it was inside the price, and the tax. */
  gstRate: string;
  gstIncluded: boolean;
  tax: string;
  /** The HSN code it was sold under, on a GST sale. */
  hsnCode: string | null;
}

export interface SaleReturnDto {
  id: string;
  /** The credit slip number, e.g. RET-000001. */
  number: string | null;
  createdAt: string;
  reason: string | null;
  note: string | null;
  refundMode: "money" | "credit" | "none";
  /** What the goods were worth to the customer. */
  value: string;
  /** What was paid back or credited - can be less than the value. */
  refundAmount: string;
  refundMethodCode: string | null;
  refundAccountId: string | null;
  refundAccountName: string | null;
  items: { saleItemId: string; quantity: number; value: string }[];
  /** GST inside the goods that came back. */
  goodsTax: string;
  /** GST given back with the refund: the goods' GST in the same share as the money. */
  refundTax: string;
}

export interface SalePaymentDto {
  id: string;
  paymentMethodId: string;
  paymentMethodCode: string;
  paymentMethodName: string;
  paymentAccountId: string | null;
  paymentAccountName: string | null;
  amount: string;
  reference: string | null;
}

export interface SaleDto {
  id: string;
  /** The receipt number, e.g. A-000124. */
  number: string | null;
  storeId: string;
  customerId: string | null;
  /** null for a walk-in. */
  customerName: string | null;
  /** When the sale happened. */
  soldAt: string;
  source: "admin" | "pos";
  /** The till that made it, for a till sale. */
  tillName: string | null;
  /** What is on the customer's paper; differs from `number` only when two were printed alike. */
  printedNumber: string | null;
  /** What the server noticed about a till sale that nobody has checked yet. */
  openFlags: { id: string; kind: string; details: unknown; createdAt: string }[];
  status: "draft" | "completed" | "voided";
  subtotal: string;
  /** Everything taken off - line discounts plus the bill discount. */
  discount: string;
  billDiscountType: "amount" | "percent" | null;
  billDiscountValue: string | null;
  billDiscount: string;
  discountReason: string | null;
  total: string;
  /** All GST on the bill (CGST and SGST are half each). */
  tax: string;
  /** The store's GST details it was sold under; null when sold without GST. */
  gstin: string | null;
  gstBusinessName: string | null;
  /** The store's name today (the bill's heading when it has no GST name). */
  storeName: string;
  /**
   * What the bill prints under the name, as it was when the sale was made: the GST address on a
   * GST sale, the store's address otherwise. Empty on older sales made before it was kept.
   */
  address: string | null;
  phone: string | null;
  email: string | null;
  /** Why it was cancelled, for a voided sale. */
  voidReason: string | null;
  lines: SaleLineDto[];
  payments: SalePaymentDto[];
  /** Completed returns, oldest first. */
  returns: SaleReturnDto[];
}

/** A numeric(12,3) quantity as Prisma returns it. */
type Quantity = { toString(): string };

/** A Prisma Decimal (or anything shaped like one). */
interface Money {
  toFixed(decimalPlaces: number): string;
  toNumber(): number;
}

/** Two decimals always ("250.00", never "250"), the same as previewSale's amounts. */
const rupees = (value: Money): string => value.toFixed(2);

interface SaleRow {
  id: string;
  store_id: string;
  customer_id: string | null;
  customers: { name: string } | null;
  sale_number: string | null;
  sold_at: Date;
  source: string;
  printed_receipt_number: string | null;
  pos_devices: { name: string } | null;
  sale_flags: { id: string; kind: string; details: unknown; created_at: Date }[];
  status: string;
  subtotal_amount: Money;
  discount_amount: Money;
  bill_discount_type: string | null;
  bill_discount_value: Money | null;
  bill_discount_amount: Money;
  discount_reason: string | null;
  void_reason: string | null;
  total_amount: Money;
  tax_amount: Money;
  gstin: string | null;
  gst_business_name: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  stores: { name: string };
  sale_returns: {
    id: string;
    return_number: string | null;
    created_at: Date;
    reason: string | null;
    note: string | null;
    refund_mode: string;
    value_amount: Money;
    refund_amount: Money;
    refund_account_id: string | null;
    payment_methods: { code: string } | null;
    payment_accounts: { name: string } | null;
    sale_return_items: {
      sale_item_id: string;
      sale_item_batch_id: string;
      quantity: Quantity;
      value_amount: Money;
    }[];
  }[];
  sale_items: {
    id: string;
    variant_id: string;
    quantity: Quantity;
    unit_price: Money;
    discount_amount: Money;
    bill_discount_share: Money;
    line_discount_type: string | null;
    line_discount_value: Money | null;
    line_total: Money;
    tax_amount: Money;
    gst_rate: Money;
    gst_included: boolean;
    hsn_code: string | null;
    variants: {
      name: string;
      sku: string | null;
      units: { code: string; allow_decimals: boolean };
      sellables: { id: string; name: string; kind: string; categories: { name: string } };
    };
    sale_item_batches: {
      id: string;
      quantity: Quantity;
      inventory_batches: { unit_cost: Money };
    }[];
  }[];
  sale_payments: {
    id: string;
    payment_method_id: string;
    payment_account_id: string | null;
    amount: Money;
    reference: string | null;
    payment_methods: { name: string; code: string };
    payment_accounts: { name: string } | null;
  }[];
}

const kind = (value: string | null): "amount" | "percent" | null =>
  value === "amount" || value === "percent" ? value : null;

export function toSaleDto(row: SaleRow): SaleDto {
  // Units brought back per line, across every completed return (the select only loads those).
  const returnedByItem = new Map<string, number>();
  for (const ret of row.sale_returns) {
    for (const item of ret.sale_return_items) {
      returnedByItem.set(
        item.sale_item_id,
        addQuantities(returnedByItem.get(item.sale_item_id) ?? 0, toQuantity(item.quantity)),
      );
    }
  }
  // Same-moment returns (only possible inside one transaction) fall back to their slip numbers.
  const returns = [...row.sale_returns].sort(
    (a, b) =>
      a.created_at.getTime() - b.created_at.getTime() ||
      (a.return_number ?? "").localeCompare(b.return_number ?? ""),
  );
  const taxes = returnTaxes(
    row.sale_items.map((item) => ({
      id: item.id,
      quantity: toQuantity(item.quantity),
      total: toPaise(item.line_total.toFixed(2)),
      tax: toPaise(item.tax_amount.toFixed(2)),
    })),
    returns.map((ret) => ({
      items: ret.sale_return_items.map((item) => ({
        saleItemId: item.sale_item_id,
        quantity: toQuantity(item.quantity),
      })),
      value: toPaise(ret.value_amount.toFixed(2)),
      refund: toPaise(ret.refund_amount.toFixed(2)),
    })),
  );
  const paise = (value: number) => (value / 100).toFixed(2);
  const backByBatch = returnedByBatch(row.sale_returns);
  return {
    id: row.id,
    number: row.sale_number,
    storeId: row.store_id,
    customerId: row.customer_id,
    customerName: row.customers?.name ?? null,
    soldAt: row.sold_at.toISOString(),
    source: row.source === "pos" ? "pos" : "admin",
    tillName: row.pos_devices?.name ?? null,
    printedNumber: row.printed_receipt_number,
    openFlags: row.sale_flags.map((flag) => ({
      id: flag.id,
      kind: flag.kind,
      details: flag.details,
      createdAt: flag.created_at.toISOString(),
    })),
    status: row.status === "voided" ? "voided" : row.status === "draft" ? "draft" : "completed",
    subtotal: rupees(row.subtotal_amount),
    discount: rupees(row.discount_amount),
    billDiscountType: kind(row.bill_discount_type),
    billDiscountValue: row.bill_discount_value ? rupees(row.bill_discount_value) : null,
    billDiscount: rupees(row.bill_discount_amount),
    discountReason: row.discount_reason,
    voidReason: row.void_reason,
    total: rupees(row.total_amount),
    tax: rupees(row.tax_amount),
    gstin: row.gstin,
    gstBusinessName: row.gst_business_name,
    storeName: row.stores.name,
    address: row.address,
    phone: row.phone,
    email: row.email,
    lines: row.sale_items.map((item) => {
      const { cost, returnedCost } = lineCost(item.sale_item_batches, backByBatch);
      return {
        id: item.id,
        variantId: item.variant_id,
        productId: item.variants.sellables.id,
        productName: item.variants.sellables.name,
        variantName: item.variants.name,
        categoryName: item.variants.sellables.categories.name,
        sku: item.variants.sku,
        unit: item.variants.units.code,
        unitAllowsDecimals: item.variants.units.allow_decimals,
        service: item.variants.sellables.kind === "made_to_order",
        quantity: toQuantity(item.quantity),
        unitPrice: rupees(item.unit_price),
        lineDiscountType: kind(item.line_discount_type),
        lineDiscountValue: item.line_discount_value ? rupees(item.line_discount_value) : null,
        discount: rupees(item.discount_amount),
        billShare: rupees(item.bill_discount_share),
        lineTotal: rupees(item.line_total),
        cost: paise(cost),
        returnedCost: paise(returnedCost),
        returned: returnedByItem.get(item.id) ?? 0,
        gstRate: rupees(item.gst_rate),
        gstIncluded: item.gst_included,
        tax: rupees(item.tax_amount),
        hsnCode: item.hsn_code,
      };
    }),
    payments: row.sale_payments.map((payment) => ({
      id: payment.id,
      paymentMethodId: payment.payment_method_id,
      paymentMethodCode: payment.payment_methods.code,
      paymentMethodName: payment.payment_methods.name,
      paymentAccountId: payment.payment_account_id,
      paymentAccountName: payment.payment_accounts?.name ?? null,
      amount: rupees(payment.amount),
      reference: payment.reference,
    })),
    returns: returns.map((ret, index) => ({
      id: ret.id,
      number: ret.return_number,
      createdAt: ret.created_at.toISOString(),
      reason: ret.reason,
      note: ret.note,
      refundMode:
        ret.refund_mode === "money" ? "money" : ret.refund_mode === "credit" ? "credit" : "none",
      value: rupees(ret.value_amount),
      refundAmount: rupees(ret.refund_amount),
      refundMethodCode: ret.payment_methods?.code ?? null,
      refundAccountId: ret.refund_account_id,
      refundAccountName: ret.payment_accounts?.name ?? null,
      items: ret.sale_return_items.map((item) => ({
        saleItemId: item.sale_item_id,
        quantity: toQuantity(item.quantity),
        value: rupees(item.value_amount),
      })),
      goodsTax: paise(taxes[index]!.goodsTax),
      refundTax: paise(taxes[index]!.refundedTax),
    })),
  };
}

export const SALE_SELECT = {
  id: true,
  store_id: true,
  customer_id: true,
  customers: { select: { name: true } },
  sale_number: true,
  sold_at: true,
  source: true,
  printed_receipt_number: true,
  pos_devices: { select: { name: true } },
  sale_flags: {
    where: { resolved_at: null },
    orderBy: { kind: "asc" },
    select: { id: true, kind: true, details: true, created_at: true },
  },
  status: true,
  subtotal_amount: true,
  discount_amount: true,
  bill_discount_type: true,
  bill_discount_value: true,
  bill_discount_amount: true,
  discount_reason: true,
  void_reason: true,
  total_amount: true,
  tax_amount: true,
  gstin: true,
  gst_business_name: true,
  address: true,
  phone: true,
  email: true,
  stores: { select: { name: true } },
  // Completed returns only - a draft exists only inside the transaction that makes it.
  sale_returns: {
    where: { status: "completed" },
    // Not by id: the till makes a return's id, so it says nothing about order. Slip numbers count up.
    orderBy: { created_at: "asc" },
    select: {
      id: true,
      return_number: true,
      created_at: true,
      reason: true,
      note: true,
      refund_mode: true,
      value_amount: true,
      refund_amount: true,
      refund_account_id: true,
      payment_methods: { select: { code: true } },
      payment_accounts: { select: { name: true } },
      sale_return_items: {
        orderBy: { id: "asc" },
        select: {
          sale_item_id: true,
          sale_item_batch_id: true,
          quantity: true,
          value_amount: true,
        },
      },
    },
  },
  // uuidv7 ids are time-ordered; created_at can't order rows made in one transaction (all equal).
  sale_items: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      variant_id: true,
      quantity: true,
      unit_price: true,
      discount_amount: true,
      bill_discount_share: true,
      line_discount_type: true,
      line_discount_value: true,
      line_total: true,
      tax_amount: true,
      gst_rate: true,
      gst_included: true,
      hsn_code: true,
      variants: {
        select: {
          name: true,
          sku: true,
          units: { select: { code: true, allow_decimals: true } },
          sellables: {
            select: { id: true, name: true, kind: true, categories: { select: { name: true } } },
          },
        },
      },
      sale_item_batches: {
        select: { id: true, quantity: true, inventory_batches: { select: { unit_cost: true } } },
      },
    },
  },
  sale_payments: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      payment_method_id: true,
      payment_account_id: true,
      amount: true,
      reference: true,
      payment_methods: { select: { name: true, code: true } },
      payment_accounts: { select: { name: true } },
    },
  },
} as const;
