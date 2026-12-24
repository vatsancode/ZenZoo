"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Button,
  Card,
  DatePicker,
  IconButton,
  Input,
  NumberInput,
  Select,
  Switch,
  textStyle,
  useScreenSize,
  useToast,
} from "@zenzoo/ui-web";
import { useNavigate } from "../../lib/useNavigate";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  createPurchase,
  createPurchasePayment,
  getPurchase,
  recordReceivedPurchase,
  updatePurchase,
  type Purchase,
  type PurchaseInput,
} from "./purchases";
import { today } from "../../lib/date-ranges";
import { formatPrice } from "../../lib/stock-display";
import { useAccess } from "../../lib/access";
import { createProduct, type CreateProductInput } from "../../lib/realProducts";
import {
  createPurchaseVariant,
  lookupAccounts,
  lookupCategories,
  lookupPaymentMethods,
  lookupPurchasableProducts,
  lookupUnits,
  lookupVendors,
  type AccountLookup,
  type PaymentMethodLookup,
  type PurchasableProduct,
  type VendorLookup,
} from "../../lib/lookups";
import type { Unit as RealUnit } from "../settings/units";
import type { CategoryResponse } from "../../lib/catalogue";
import ProductPicker, { type PickedItem } from "./ProductPicker";
import AddProductSheet from "../../components/AddProductSheet";
import FormField from "../../components/FormField";
import PageHeader from "../../components/PageHeader";
import VariantSheet from "../../components/VariantSheet";
import type { VariantInput } from "../stocks/stocks";
import PaymentsModal, {
  countedRows,
  newPayRow,
  payRowProblems,
  rowsTotal,
  type PayRow,
} from "./PaymentsModal";
import { methodOptions } from "../settings/paymentMethods";
import { accountOptions } from "../settings/accounts";
import NewVendorDialog from "../vendors/NewVendorDialog";
import { useSingleFlight } from "../../lib/useSingleFlight";
import { wholeNumbersOnly } from "../../lib/unitRules";

/** A line as typed: quantity/cost/discount stay strings until the form is saved. */
interface Row {
  variantId: string;
  name: string;
  sku: string | null;
  unit: string;
  quantity: string;
  unitCost: string;
  discount: string;
}

// The server's words when this vendor already has a purchase with the invoice number.
const DUPLICATE_INVOICE = /already has a purchase with that invoice number/i;

const number = (value: string) => (value.trim() === "" ? 0 : Number(value));
const money = (value: number) => Math.round(value * 100) / 100;

function lineTotal(row: Row): number {
  return money(number(row.quantity) * number(row.unitCost) - number(row.discount));
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const { colors, spacing } = useTheme();
  const isMobile = useScreenSize() === "mobile";
  return (
    <Card style={isMobile ? { padding: spacing[4] } : undefined}>
      <div style={{ ...textStyle("headline"), color: colors.ink }}>{title}</div>
      {hint ? (
        <div style={{ ...textStyle("footnote"), color: colors.inkMuted, marginTop: spacing[1] }}>
          {hint}
        </div>
      ) : null}
      <div style={{ marginTop: spacing[6] }}>{children}</div>
    </Card>
  );
}

function SummaryLine({
  label,
  value,
  strong,
}: {
  label: string;
  value: ReactNode;
  strong?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <span
        style={{
          ...textStyle(strong ? "bodyMedium" : "body"),
          color: strong ? colors.ink : colors.inkMuted,
        }}
      >
        {label}
      </span>
      <span style={{ ...textStyle(strong ? "title2" : "data"), color: colors.ink }}>{value}</span>
    </div>
  );
}

/** A small label over one field of a product, where there is no row of column headings above it. */
function LabelledField({ label, children }: { label: string; children: ReactNode }) {
  const { colors, spacing } = useTheme();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[2], minWidth: 0 }}>
      <span style={{ ...textStyle("caption"), color: colors.inkMuted }}>{label}</span>
      {children}
    </div>
  );
}

/**
 * Creates or edits a draft, and can save either one as already received,
 * along with what has been paid for it. A payment needs a real purchase_id
 * to attach to, so payments typed here wait and are recorded right after
 * the purchase is saved. Placing an order, cancelling and receiving are
 * separate actions on PurchaseDetail.
 */
export default function PurchaseForm({ purchaseId }: { purchaseId?: string }) {
  const { colors, radius, spacing } = useTheme();
  const router = useNavigate();
  const screen = useScreenSize();
  const isDesktop = screen === "desktop";
  const isMobile = screen === "mobile";

  const { can } = useAccess();
  const [products, setProducts] = useState<PurchasableProduct[]>([]);
  const [productsState, setProductsState] = useState<"loading" | "failed" | "ready">("loading");
  const [vendors, setVendors] = useState<VendorLookup[]>([]);
  const [units, setUnits] = useState<RealUnit[]>([]);
  const [categories, setCategories] = useState<CategoryResponse[]>([]);

  const [supplierId, setSupplierId] = useState("");
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(today());
  const [rows, setRows] = useState<Row[]>([]);
  const [discount, setDiscount] = useState("");
  const [tax, setTax] = useState("");
  // Saves the purchase straight as received, with its stock counted.
  const [alreadyReceived, setAlreadyReceived] = useState(false);
  // Payments to record with a received purchase, and the popup's own copy (null while it is shut),
  // so closing the popup without Done changes nothing.
  const [payments, setPayments] = useState<PayRow[]>([]);
  const [paymentDraft, setPaymentDraft] = useState<PayRow[] | null>(null);
  const [paymentTouched, setPaymentTouched] = useState(false);
  const [methods, setMethods] = useState<PaymentMethodLookup[]>([]);
  const [accounts, setAccounts] = useState<AccountLookup[]>([]);
  const [touched, setTouched] = useState(false);
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);
  const [referenceError, setReferenceError] = useState<string | null>(null);
  const toast = useToast();
  const { busy: saving, run: runSave } = useSingleFlight();
  const [addingVariantFor, setAddingVariantFor] = useState<PurchasableProduct | null>(null);
  const [addingProduct, setAddingProduct] = useState(false);
  // What was typed in the vendor search when "Add new vendor" was chosen; null while it is shut.
  const [addingVendor, setAddingVendor] = useState<string | null>(null);
  const canAddVendor = can("vendors", "edit");

  // undefined while the draft being edited loads; null when it can't be edited.
  const [editing, setEditing] = useState<Purchase | null | undefined>(
    purchaseId ? undefined : null,
  );

  useEffect(() => {
    lookupPurchasableProducts()
      .then((list) => {
        setProducts(list);
        setProductsState("ready");
      })
      .catch(() => setProductsState("failed"));
    lookupVendors().then(setVendors);
    lookupUnits().then(setUnits);
    lookupCategories().then(setCategories);
    lookupPaymentMethods().then(setMethods);
    lookupAccounts().then(setAccounts);
  }, []);

  const byVariantId = useMemo(() => {
    const map = new Map<string, { name: string; sku: string | null; unit: string }>();
    for (const product of products) {
      for (const variant of product.variants) {
        map.set(variant.id, {
          name: `${product.name} - ${variant.name}`,
          sku: variant.sku,
          unit: variant.unit,
        });
      }
    }
    return map;
  }, [products]);

  useEffect(() => {
    if (!purchaseId) return;
    getPurchase(purchaseId).then((found) => {
      if (!found || found.status !== "draft") {
        setEditing(null);
        return;
      }
      setEditing(found);
      setSupplierId(found.supplierId);
      setReference(found.reference ?? "");
      setDate(found.date.slice(0, 10));
      // The bill-level discount is stored as a negative adjustment; found.discount is the
      // lines' own discounts added up, which the rows below already carry.
      setDiscount(found.adjustment < 0 ? String(-found.adjustment) : "");
      setTax(found.tax ? String(found.tax) : "");
      setRows(
        found.items.map((item) => ({
          variantId: item.variantId,
          name: item.name,
          sku: item.sku,
          unit: item.unit,
          quantity: String(item.quantity),
          unitCost: String(item.unitCost),
          discount: item.discount ? String(item.discount) : "",
        })),
      );
    });
  }, [purchaseId]);

  const vendorOptions = vendors
    .filter((vendor) => vendor.status === "active")
    .map((vendor) => ({ value: vendor.id, label: vendor.name }));

  const subtotal = rows.reduce(
    (sum, row) => sum + money(number(row.quantity) * number(row.unitCost)),
    0,
  );
  const lineDiscounts = rows.reduce((sum, row) => sum + money(number(row.discount)), 0);
  const total = money(subtotal - lineDiscounts - number(discount) + number(tax));

  function addPicked(items: PickedItem[]) {
    const added = items.flatMap(({ variantId, quantity }) => {
      const info = byVariantId.get(variantId);
      if (!info) return [];
      return [
        {
          variantId,
          name: info.name,
          sku: info.sku,
          unit: info.unit,
          quantity: String(quantity),
          unitCost: "",
          discount: "",
        },
      ];
    });
    setRows((current) => [...current, ...added]);
  }

  async function handleAddVariant(
    input: VariantInput,
  ): Promise<{ sku: string; error: string } | null> {
    if (!addingVariantFor) return null;
    const result = await createPurchaseVariant(addingVariantFor.id, {
      name: input.name,
      sku: input.sku.trim() === "" ? undefined : input.sku,
      basePrice: input.price,
      gstRate: input.gstRate,
      gstIncluded: input.gstIncluded,
      description: input.description,
    });
    if (typeof result === "string") {
      return { sku: input.sku, error: result };
    }
    setProducts((current) =>
      current.map((product) => (product.id === result.id ? result : product)),
    );
    setAddingVariantFor(null);
    return null;
  }

  function closeVendorDialog() {
    setAddingVendor(null);
    setTimeout(() => document.getElementById("purchase-vendor")?.focus(), 0);
  }

  function pickVendor({ id, name, status }: VendorLookup) {
    // The list is in name order; a new one goes in its place, not at the end.
    setVendors((current) =>
      [...current.filter((vendor) => vendor.id !== id), { id, name, status }].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    );
    setSupplierId(id);
    setReferenceError(null);
    closeVendorDialog();
  }

  async function handleAddProduct(
    input: CreateProductInput,
  ): Promise<{ sku: string; error: string } | null> {
    const result = await createProduct(input);
    if (typeof result === "string") {
      return { sku: input.sku ?? "", error: result };
    }
    // Keep only what the picker shows, the same view the server's purchase lookup gives.
    setProducts((current) => [
      ...current,
      {
        id: result.id,
        name: result.name,
        variants: result.variants
          .filter((variant) => variant.status === "active")
          .map(({ id, name, sku, unit }) => ({ id, name, sku, unit })),
      },
    ]);
    setAddingProduct(false);

    // The whole point of creating it here is to buy it on this purchase -
    // add it to the line items straight away, same shape addPicked uses,
    // just with a sensible quantity of 1 instead of nothing typed yet.
    const variant = result.variants[0];
    if (variant) {
      setRows((current) => [
        ...current,
        {
          variantId: variant.id,
          name: `${result.name} - ${variant.name}`,
          sku: variant.sku,
          unit: variant.unit,
          quantity: "1",
          unitCost: "",
          discount: "",
        },
      ]);
    }
    return null;
  }

  function updateRow(variantId: string, patch: Partial<Row>) {
    setRows((current) =>
      current.map((row) => (row.variantId === variantId ? { ...row, ...patch } : row)),
    );
  }

  const problems: string[] = [];
  if (supplierId === "") problems.push("Choose a vendor.");
  if (date === "") problems.push("Choose the purchase date.");
  if (rows.length === 0) problems.push("Add at least one product.");
  rows.forEach((row) => {
    const quantity = number(row.quantity);
    if (!(quantity > 0) || (wholeNumbersOnly(row.unit) && !Number.isInteger(quantity))) {
      problems.push(`Enter a valid quantity for ${row.name}.`);
    }
    if (row.unitCost.trim() === "" || !(number(row.unitCost) >= 0)) {
      problems.push(`Enter the purchase cost for ${row.name}.`);
    }
    const gross = number(row.quantity) * number(row.unitCost);
    const off = number(row.discount);
    if (!(off >= 0) || off > gross) {
      problems.push(`The discount on ${row.name} can't be more than its value.`);
    }
  });
  const extraDiscountBad = discount.trim() !== "" && !(number(discount) >= 0);
  const taxBad = tax.trim() !== "" && !(number(tax) >= 0);
  if (extraDiscountBad) {
    problems.push("Enter the extra discount as an amount like 100.");
  }
  if (taxBad) {
    problems.push("Enter the tax as an amount like 180.");
  }
  if (total < 0) problems.push("Discount is more than the purchase value.");

  // Long enough to read and find the field, which stays marked in red after the toast goes.
  const showError = (message: string) => toast.show(message, { tone: "error", durationMs: 6000 });

  function openPayments() {
    setPaymentTouched(false);
    setPaymentDraft(payments.length > 0 ? payments : [newPayRow()]);
  }

  function handleReceivedChange(received: boolean) {
    setAlreadyReceived(received);
    // Goods in hand are often paid for already, so ask now; closing the popup means not yet paid.
    if (received) openPayments();
  }

  function keepPayments() {
    if (!paymentDraft) return;
    setPaymentTouched(true);
    if (payRowProblems(paymentDraft).length > 0) return;
    setPayments(countedRows(paymentDraft));
    setPaymentDraft(null);
  }

  /** Records the payments typed here. Returns what went wrong, or null. */
  async function recordPayments(id: string): Promise<string | null> {
    for (const [saved, row] of payments.entries()) {
      const result = await createPurchasePayment(id, {
        paymentMethodId: row.method,
        paymentAccountId: row.accountId,
        amount: Number(row.amount),
        date: row.date,
      }).catch(() => "Couldn't reach the server.");
      if (typeof result === "string") {
        const missing = formatPrice(rowsTotal(payments.slice(saved)));
        return `Purchase saved, but the ${missing} payment was not: ${result} Check the Payments tab, then use Record payment.`;
      }
    }
    return null;
  }

  function save() {
    return runSave(async () => {
      setTouched(true);
      const [firstProblem, ...otherProblems] = problems;
      if (firstProblem) {
        // One toast for the lot, not a pile of them.
        const more = otherProblems.length;
        showError(more > 0 ? `${firstProblem} ${more} more to fix.` : firstProblem);
        return;
      }

      const input: PurchaseInput = {
        supplierId,
        reference,
        date,
        adjustment: -money(number(discount)),
        tax: money(number(tax)),
        items: rows.map((row) => ({
          variantId: row.variantId,
          quantity: number(row.quantity),
          unitCost: number(row.unitCost),
          discount: number(row.discount),
        })),
      };
      const result = purchaseId
        ? await updatePurchase(purchaseId, input, alreadyReceived)
        : alreadyReceived
          ? await recordReceivedPurchase(input)
          : await createPurchase(input);
      if (typeof result === "string") {
        // A repeated invoice number is refused by the database; show it on the invoice field.
        if (DUPLICATE_INVOICE.test(result)) {
          setReferenceError(result);
          document.getElementById("purchase-reference")?.focus();
        }
        showError(result);
        return;
      }
      if (alreadyReceived) {
        // The purchase is saved either way, so go to it even when a payment failed.
        const paymentProblem = await recordPayments(result.id);
        if (paymentProblem) showError(paymentProblem);
      }
      router.push(`/purchases/${encodeURIComponent(result.id)}`);
      // Stay locked until the detail page opens, or another click saves the purchase again.
      return "leaving";
    });
  }

  const rowInput = (invalid: boolean): React.CSSProperties => ({
    borderColor: invalid ? colors.danger : colors.border,
  });

  const grid12: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns: "repeat(12, minmax(0, 1fr))",
    columnGap: spacing[3],
    rowGap: spacing[6],
    alignItems: "start",
  };

  const phoneButton = isMobile ? { flex: "1 1 auto", paddingInline: spacing[3] } : undefined;

  const itemColumns = "minmax(0, 1fr) 110px 130px 130px 120px 36px";

  if (purchaseId && editing === undefined) {
    return (
      <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>Loading purchase...</div>
    );
  }
  if (purchaseId && editing === null) {
    return (
      <>
        <PageHeader
          title="Can't edit this purchase"
          backHref="/purchases"
          backLabel="Back to purchases"
        />
        <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>
          Only a draft purchase can be edited. Once an order is placed it is locked.
        </div>
      </>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <PageHeader
        title={purchaseId ? "Edit purchase" : "New purchase"}
        subtitle={
          purchaseId
            ? "Change this draft before placing the order"
            : "Record what you're buying from a vendor"
        }
        backHref={purchaseId ? `/purchases/${encodeURIComponent(purchaseId)}` : "/purchases"}
        backLabel={purchaseId ? "Back to purchase" : "Back to purchases"}
      />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: isDesktop ? "minmax(0, 1fr) 340px" : "minmax(0, 1fr)",
          gap: spacing[6],
          alignItems: "start",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
          <Section
            title="Products"
            hint="Pick products or variants, then set the quantity and what you're paying for each."
          >
            <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
              <ProductPicker
                products={products}
                loadState={productsState}
                addedVariantIds={rows.map((row) => row.variantId)}
                onPickMany={addPicked}
                onAddVariant={setAddingVariantFor}
                // Creating a brand-new product is a Stocks action, so it's only offered to a role
                // that holds it; the API refuses createProduct for anyone else regardless.
                onAddProduct={can("stocks", "edit") ? () => setAddingProduct(true) : undefined}
              />

              <VariantSheet
                open={addingVariantFor !== null}
                variant={null}
                existingNames={addingVariantFor?.variants.map((variant) => variant.name) ?? []}
                allowZeroStock
                onClose={() => setAddingVariantFor(null)}
                onSubmit={handleAddVariant}
              />

              <AddProductSheet
                open={addingProduct && can("stocks", "edit")}
                existingNames={products.map((product) => product.name)}
                units={units}
                onUnitsChanged={setUnits}
                categories={categories}
                canCreateCategory={can("settings", "edit")}
                canCreateUnit={can("settings", "edit")}
                onCategoryCreated={(row) => setCategories((current) => [...current, row])}
                onClose={() => setAddingProduct(false)}
                onSubmit={handleAddProduct}
              />

              {rows.length === 0 ? (
                <div
                  style={{
                    ...textStyle("callout"),
                    color: colors.inkMuted,
                    textAlign: "center",
                    padding: `${spacing[8]}px ${spacing[4]}px`,
                    backgroundColor: colors.surfaceSunken,
                    borderRadius: radius.lg,
                  }}
                >
                  {touched ? "Add at least one product to continue." : "No products added yet."}
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: spacing[1] }}>
                  <div
                    style={{
                      display: isDesktop ? "grid" : "none",
                      gridTemplateColumns: itemColumns,
                      columnGap: spacing[3],
                      padding: `0 ${spacing[4]}px ${spacing[2]}px`,
                      ...textStyle("caption"),
                      color: colors.inkMuted,
                    }}
                  >
                    <span>PRODUCT</span>
                    <span>QUANTITY</span>
                    <span>COST / UNIT (₹)</span>
                    <span>DISCOUNT (₹)</span>
                    <span style={{ textAlign: "right" }}>LINE TOTAL</span>
                    <span />
                  </div>
                  {rows.map((row, index) => {
                    const quantity = number(row.quantity);
                    const quantityBad =
                      touched &&
                      (!(quantity > 0) ||
                        (wholeNumbersOnly(row.unit) && !Number.isInteger(quantity)));
                    const discountBad =
                      touched &&
                      (!(number(row.discount) >= 0) ||
                        number(row.discount) > number(row.quantity) * number(row.unitCost));
                    const costBad =
                      touched && (row.unitCost.trim() === "" || !(number(row.unitCost) >= 0));
                    const name = (
                      <div style={{ minWidth: 0 }}>
                        <div style={{ ...textStyle("body"), color: colors.ink }}>{row.name}</div>
                        {row.sku ? (
                          <div style={{ ...textStyle("dataSmall"), color: colors.inkMuted }}>
                            {row.sku}
                          </div>
                        ) : null}
                      </div>
                    );
                    const quantityInput = (
                      <NumberInput
                        decimals={3}
                        autoComplete="off"
                        placeholder={`0 ${row.unit}`}
                        aria-label={`Quantity of ${row.name}`}
                        value={row.quantity}
                        style={rowInput(quantityBad)}
                        aria-invalid={quantityBad ? true : undefined}
                        onChange={(typed) => updateRow(row.variantId, { quantity: typed })}
                      />
                    );
                    const costInput = (
                      <NumberInput
                        autoComplete="off"
                        placeholder="0.00"
                        aria-label={`Purchase cost of ${row.name}`}
                        value={row.unitCost}
                        style={rowInput(costBad)}
                        aria-invalid={costBad ? true : undefined}
                        onChange={(typed) => updateRow(row.variantId, { unitCost: typed })}
                      />
                    );
                    const discountInput = (
                      <NumberInput
                        autoComplete="off"
                        placeholder="0.00"
                        aria-label={`Discount on ${row.name}`}
                        value={row.discount}
                        style={rowInput(discountBad)}
                        aria-invalid={discountBad ? true : undefined}
                        onChange={(typed) => updateRow(row.variantId, { discount: typed })}
                      />
                    );
                    const totalText = (
                      <span style={{ ...textStyle("data"), color: colors.ink, textAlign: "right" }}>
                        {formatPrice(lineTotal(row))}
                      </span>
                    );
                    const removeButton = (
                      <IconButton
                        icon="close"
                        label={`Remove ${row.name}`}
                        onClick={() =>
                          setRows((current) =>
                            current.filter((item) => item.variantId !== row.variantId),
                          )
                        }
                      />
                    );
                    if (!isDesktop) {
                      // Too narrow for six columns: the name on its own line, the fields under it.
                      return (
                        <div
                          key={row.variantId}
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: spacing[3],
                            padding: `${spacing[4]}px 0`,
                            borderTop: index === 0 ? "none" : `1px solid ${colors.border}`,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "flex-start",
                              justifyContent: "space-between",
                              gap: spacing[3],
                            }}
                          >
                            {name}
                            {removeButton}
                          </div>
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns: `repeat(${isMobile ? 2 : 4}, minmax(0, 1fr))`,
                              gap: spacing[3],
                            }}
                          >
                            <LabelledField label="QUANTITY">{quantityInput}</LabelledField>
                            <LabelledField label="COST / UNIT (₹)">{costInput}</LabelledField>
                            <LabelledField label="DISCOUNT (₹)">{discountInput}</LabelledField>
                            <div style={{ textAlign: "right" }}>
                              <LabelledField label="LINE TOTAL">
                                <span
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "flex-end",
                                    minHeight: 44,
                                  }}
                                >
                                  {totalText}
                                </span>
                              </LabelledField>
                            </div>
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={row.variantId}
                        onMouseEnter={() => setHoveredRow(row.variantId)}
                        onMouseLeave={() =>
                          setHoveredRow((current) => (current === row.variantId ? null : current))
                        }
                        style={{
                          display: "grid",
                          gridTemplateColumns: itemColumns,
                          columnGap: spacing[3],
                          alignItems: "center",
                          minHeight: 72,
                          padding: `${spacing[3]}px ${spacing[4]}px`,
                          borderRadius: radius.lg,
                          backgroundColor:
                            hoveredRow === row.variantId
                              ? `color-mix(in srgb, ${colors.ink} 5%, transparent)`
                              : "transparent",
                          transition: "background-color 120ms ease",
                        }}
                      >
                        {name}
                        {quantityInput}
                        {costInput}
                        {discountInput}
                        {totalText}
                        {removeButton}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Section>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
          <Section title="Purchase details">
            <div style={grid12}>
              <FormField
                id="purchase-vendor"
                label="VENDOR"
                span={12}
                error={touched && supplierId === "" ? "Choose a vendor." : null}
              >
                <Select
                  id="purchase-vendor"
                  options={vendorOptions}
                  value={supplierId}
                  placeholder="Choose a vendor"
                  creatable={canAddVendor}
                  createLabel="Add new vendor"
                  hint={
                    canAddVendor
                      ? undefined
                      : "Need a new vendor? Ask someone with Vendors access to add it."
                  }
                  onCreateRequest={setAddingVendor}
                  onChange={(next) => {
                    setSupplierId(next);
                    setReferenceError(null);
                  }}
                />
              </FormField>
              <NewVendorDialog
                typed={addingVendor}
                vendors={vendors}
                onClose={closeVendorDialog}
                onPicked={pickVendor}
              />
              <FormField
                id="purchase-reference"
                label="INVOICE NUMBER (OPTIONAL)"
                span={12}
                error={referenceError}
              >
                <Input
                  id="purchase-reference"
                  autoComplete="off"
                  placeholder="From the vendor's bill"
                  value={reference}
                  aria-invalid={referenceError ? true : undefined}
                  onChange={(event) => {
                    setReference(event.target.value);
                    setReferenceError(null);
                  }}
                />
              </FormField>
              <FormField id="purchase-date" label="PURCHASE DATE" span={12}>
                <DatePicker id="purchase-date" value={date} clearable={false} onChange={setDate} />
              </FormField>
            </div>
          </Section>
          <Card style={isMobile ? { padding: spacing[4] } : undefined}>
            <div style={{ ...textStyle("headline"), color: colors.ink, marginBottom: spacing[5] }}>
              Summary
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
              <SummaryLine label="Subtotal" value={formatPrice(subtotal)} />
              {[
                {
                  id: "purchase-discount",
                  label: "Extra discount (₹)",
                  value: discount,
                  set: setDiscount,
                  bad: extraDiscountBad || total < 0,
                },
                { id: "purchase-tax", label: "Tax (₹)", value: tax, set: setTax, bad: taxBad },
              ].map((field) => (
                <div
                  key={field.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: spacing[3],
                  }}
                >
                  <label
                    htmlFor={field.id}
                    style={{ ...textStyle("body"), color: colors.inkMuted }}
                  >
                    {field.label}
                  </label>
                  <div style={{ width: 120 }}>
                    <NumberInput
                      id={field.id}
                      autoComplete="off"
                      placeholder="0.00"
                      value={field.value}
                      aria-invalid={touched && field.bad ? true : undefined}
                      onChange={field.set}
                    />
                  </div>
                </div>
              ))}
              <hr
                style={{
                  width: "100%",
                  height: 0,
                  margin: 0,
                  border: "none",
                  borderTop: `1px solid ${colors.border}`,
                }}
              />
              <SummaryLine label="Total" value={formatPrice(total)} strong />
            </div>
          </Card>
        </div>
      </div>

      <div
        style={{
          position: "sticky",
          bottom: isMobile ? spacing[3] : spacing[6],
          zIndex: 5,
          marginTop: spacing[6],
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          // On a phone the total goes above the buttons, which share the width.
          flexWrap: isDesktop ? undefined : "wrap",
          gap: isMobile ? spacing[2] : spacing[4],
          padding: isMobile ? spacing[3] : `${spacing[4]}px ${spacing[6]}px`,
          backgroundColor: colors.surfaceRaised,
          border: `1px solid ${colors.border}`,
          borderRadius: radius.lg,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: spacing[4] }}>
          <span style={{ ...textStyle("body"), color: colors.inkMuted }}>
            Total{" "}
            <span style={{ ...textStyle("title2"), color: colors.ink }}>{formatPrice(total)}</span>
          </span>
          {alreadyReceived ? (
            <Button
              type="button"
              variant="secondary"
              onClick={openPayments}
              style={{ backgroundColor: "transparent", border: `1px solid ${colors.border}` }}
            >
              {payments.length > 0
                ? `Paid ${formatPrice(rowsTotal(payments))} · Edit`
                : "Add payment"}
            </Button>
          ) : null}
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            flexWrap: isMobile ? "wrap" : undefined,
            gap: spacing[3],
            width: isMobile ? "100%" : undefined,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: spacing[3],
              flex: isMobile ? "1 1 100%" : undefined,
              marginRight: isMobile ? undefined : spacing[3],
            }}
          >
            <label
              htmlFor="purchase-already-received"
              style={{ ...textStyle("bodyMedium"), color: colors.ink }}
            >
              Already received this purchase
            </label>
            <Switch
              id="purchase-already-received"
              checked={alreadyReceived}
              onChange={handleReceivedChange}
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            style={phoneButton}
            onClick={() =>
              router.push(
                purchaseId ? `/purchases/${encodeURIComponent(purchaseId)}` : "/purchases",
              )
            }
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={saving}
            onClick={() => void save()}
            style={phoneButton}
          >
            {alreadyReceived ? "Save as received" : purchaseId ? "Save changes" : "Save as draft"}
          </Button>
        </div>
      </div>

      <PaymentsModal
        open={paymentDraft !== null}
        onClose={() => setPaymentDraft(null)}
        title="Record payment"
        subtitle="Already paid the vendor? Enter it here. If not, close this and pay later."
        rows={paymentDraft ?? []}
        onRowsChange={setPaymentDraft}
        showErrors={paymentTouched}
        footerNote={
          paymentTouched && payRowProblems(paymentDraft ?? []).length > 0 ? (
            <span style={{ color: colors.danger }} role="alert">
              {payRowProblems(paymentDraft ?? [])[0]}
            </span>
          ) : (
            `${formatPrice(rowsTotal(paymentDraft ?? []))} of ${formatPrice(total)} · recorded when you save the purchase`
          )
        }
        doneLabel="Done"
        methodOptions={methodOptions(methods)}
        accountOptions={accountOptions(accounts)}
        onDone={keepPayments}
      />
    </div>
  );
}
