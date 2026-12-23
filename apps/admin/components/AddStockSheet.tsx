"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, Input, NumberInput, Sheet, Switch, Textarea, textStyle } from "@zenzoo/ui-web";
import { useEffect, useState, type KeyboardEvent } from "react";
import { unitOptions, type Unit } from "../features/settings/units";
import {
  priceProblem,
  quantityProblem,
  toPrice,
  unitCostProblem,
} from "../features/stocks/stock-validation";
import type { CategoryResponse } from "../lib/catalogue";
import { DESCRIPTION_MAX, type RealProduct } from "../lib/realProducts";
import CategoryPicker from "./CategoryPicker";
import FormField from "./FormField";
import GstFields, { HsnField, NO_GST, gstPayload, gstProblem } from "./GstFields";
import { hsnProblem } from "@zenzoo/pricing";
import { useSingleFlight } from "../lib/useSingleFlight";
import UnitPicker from "./UnitPicker";

/** Everything this form collects, flat - the caller decides which real actions to call with it. */
export interface StockFormInput {
  name: string;
  hasVariants: boolean;
  variantName: string;
  sku: string;
  price: number;
  gstRate: number;
  gstIncluded: boolean;
  hsnCode: string;
  /** The product's one variant's description (the first variant's, when adding with variants). */
  description: string;
  openingUnitCost: number;
  openingQuantity: number;
  unitId: string;
  categoryId: string;
}

interface AddStockSheetProps {
  open: boolean;
  /** Names already in use, so a new product can't clash - excludes the product being edited, if any. */
  existingNames: string[];
  /** When set, the sheet edits this product instead of adding a new one. */
  product?: RealProduct | null;
  /** Starting name and price for a new product, e.g. a held till sale's missing item. */
  prefill?: { name: string; price: string } | null;
  /** Every unit of the shop, switched-off ones included - fetched by the caller, live. */
  units: Unit[];
  /** The new list, after a unit was added or switched on from here. */
  onUnitsChanged: (units: Unit[]) => void;
  /** This store's full category tree, flat - fetched by the caller, live. */
  categories: CategoryResponse[];
  /**
   * Quick-create of a unit / category from the dropdowns. Each is offered only when its flag is
   * set - the caller passes the Settings write permission, not Stocks'. Both are saved
   * from their own dialog, before the product; the caller keeps `units` and `categories` current
   * through `onUnitsChanged` and `onCategoryCreated`.
   */
  canCreateUnit?: boolean;
  canCreateCategory?: boolean;
  onCategoryCreated: (row: CategoryResponse) => void;
  onClose: () => void;
  /**
   * Returns what clashed and why, or null on success: the SKU by default, or the name when
   * `field` is "name" (a product with that name was found on the server).
   */
  onSubmit: (
    input: StockFormInput,
  ) => Promise<{ sku: string; error: string; field?: "name"; name?: string } | null>;
}

function focusField(id: string) {
  document.getElementById(id)?.focus();
}

/**
 * Creates or edits a product. "Available"/"Purchase price" are only asked
 * when adding, and only mean something when a quantity is actually given -
 * they become a real opening-stock batch, not a disguised purchase (see
 * createProduct/recordOpeningStock on the backend). Editing never touches
 * stock here; that only ever happens through a real delivery.
 */
export default function AddStockSheet({
  open,
  existingNames,
  product = null,
  prefill = null,
  units,
  onUnitsChanged,
  categories,
  canCreateUnit = false,
  canCreateCategory = false,
  onCategoryCreated,
  onClose,
  onSubmit,
}: AddStockSheetProps) {
  const { colors, radius, spacing } = useTheme();

  const [name, setName] = useState("");
  const [hasVariants, setHasVariants] = useState(false);
  const [variantName, setVariantName] = useState("");
  const [sku, setSku] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unitId, setUnitId] = useState("");
  const [price, setPrice] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [gst, setGst] = useState(NO_GST);
  const [hsn, setHsn] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState("");
  const [skuError, setSkuError] = useState<{ sku: string; message: string } | null>(null);
  // A name the server says is taken, kept until the name is changed.
  const [nameClash, setNameClash] = useState<{ name: string; message: string } | null>(null);
  const [touched, setTouched] = useState(false);
  const { busy: submitting, run: runSave } = useSingleFlight();

  const topLevelCategories = categories.filter((category) => category.parentId === null);

  const isEditing = product !== null;
  // A product with more than its one starting variant keeps each variant's
  // own SKU, price and stock on the variants page - only name/category/unit
  // are editable here. Unit is the exception: every variant under a product
  // shares one, so it's still a real product-level field even then.
  const editingVariants = isEditing && product.variantCount > 1;
  // Named for the common case, but works as "the product's first variant"
  // for any count - every variant shares a unit, so any of them will do.
  const soleVariant = isEditing ? product.variants[0] : undefined;

  useEffect(() => {
    if (!open) {
      setName("");
      setHasVariants(false);
      setVariantName("");
      setSku("");
      setQuantity("");
      setUnitId("");
      setPrice("");
      setPurchasePrice("");
      setGst(NO_GST);
      setHsn("");
      setDescription("");
      setCategoryId("");
      setSubcategoryId("");
      setSkuError(null);
      setNameClash(null);
      setTouched(false);
    } else if (product) {
      // Only when the sheet opens or switches product - not when the lists change, which would
      // overwrite what the user has typed since (e.g. after adding a category here).
      setName(product.name);
      setHasVariants(product.variantCount > 1);
      setHsn(product.hsnCode ?? "");
      if (soleVariant) {
        setSku(soleVariant.sku ?? "");
        setUnitId(soleVariant.unitId);
        setPrice(soleVariant.basePrice);
        setGst({ rate: soleVariant.gstRate, included: soleVariant.gstIncluded });
        setDescription(soleVariant.description ?? "");
      }
      const matchedCategory = categories.find((category) => category.id === product.categoryId);
      const topLevelId =
        matchedCategory?.parentId === null ? matchedCategory.id : matchedCategory?.parentId;
      setCategoryId(topLevelId ?? "");
      setSubcategoryId(matchedCategory?.parentId !== null ? (matchedCategory?.id ?? "") : "");
    } else if (prefill) {
      setName(prefill.name);
      setPrice(prefill.price);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product]);

  // A new product starts on the first unit and on "Others" (or the first category), filled in
  // once the lists arrive. `current ||` keeps whatever the user has already chosen.
  useEffect(() => {
    if (!open || product) return;
    setUnitId((current) => current || unitOptions(units)[0]?.value || "");
    setCategoryId((current) => {
      if (current) return current;
      const others = topLevelCategories.find(
        (category) => category.name.toLowerCase() === "others",
      );
      return others?.id ?? topLevelCategories[0]?.id ?? "";
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product, units, categories]);

  const unitCode = units.find((unit) => unit.id === unitId)?.code ?? "";

  const nameTaken =
    existingNames.some((existing) => existing.trim().toLowerCase() === name.trim().toLowerCase()) ||
    (nameClash !== null && nameClash.name.trim().toLowerCase() === name.trim().toLowerCase());
  const nameError =
    name.trim() === ""
      ? "Enter the product name."
      : nameTaken
        ? "A product with this name already exists."
        : null;
  const variantNameError =
    hasVariants && !isEditing && variantName.trim() === ""
      ? "Name the first variant, e.g. Large."
      : null;
  // Opening stock is optional - zero means "no starting stock", not an error.
  const quantityError =
    editingVariants || isEditing || quantity.trim() === ""
      ? null
      : quantityProblem(quantity, unitCode, true);
  const priceError = editingVariants ? null : priceProblem(price);
  // Purchase price only matters once a quantity is actually given.
  const purchasePriceError =
    isEditing || quantity.trim() === "" || Number(quantity) === 0
      ? null
      : unitCostProblem(purchasePrice);
  const categoryError = categoryId === "" ? "Choose a category." : null;
  const skuMessage =
    skuError && skuError.sku.toLowerCase() === sku.trim().toLowerCase() ? skuError.message : null;

  const valid =
    !nameError &&
    !variantNameError &&
    !quantityError &&
    !priceError &&
    !purchasePriceError &&
    !categoryError &&
    (editingVariants || !gstProblem(gst)) &&
    !hsnProblem(hsn);

  function submit() {
    return runSave(async () => {
      setTouched(true);
      if (!valid) return;
      const clash = await onSubmit({
        name: name.trim(),
        hasVariants,
        variantName: variantName.trim(),
        sku: sku.trim(),
        price: toPrice(price),
        ...gstPayload(editingVariants ? NO_GST : gst),
        hsnCode: hsn.trim(),
        description: description.trim(),
        openingUnitCost: toPrice(purchasePrice),
        openingQuantity: quantity.trim() === "" ? 0 : Number(quantity),
        unitId,
        categoryId: subcategoryId || categoryId,
      });
      if (clash?.field === "name") {
        setNameClash({ name: clash.name ?? name, message: clash.error });
        focusField("add-stock-name");
      } else if (clash) {
        setSkuError({ sku: clash.sku, message: clash.error });
        focusField("add-stock-sku");
      }
    });
  }

  // Enter moves to the next field, or submits from the last one.
  const order = [
    "add-stock-name",
    ...(hasVariants && !isEditing ? ["add-stock-variant-name"] : []),
    ...(editingVariants
      ? []
      : ["add-stock-sku", "add-stock-price", ...(isEditing ? [] : ["add-stock-purchase-price"])]),
    "add-stock-unit",
    ...(editingVariants ? [] : ["add-stock-gst"]),
    ...(isEditing ? [] : ["add-stock-quantity"]),
    "add-stock-category",
    "add-stock-subcategory",
    "add-stock-hsn",
  ];
  function enterFrom(id: string) {
    return (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      const next = order[order.indexOf(id) + 1];
      if (next) focusField(next);
      else void submit();
    };
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={isEditing ? "Edit product" : "Add new product"}
      width={560}
      footer={
        <div style={{ display: "flex", gap: spacing[3] }}>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={submitting}
            style={{ flex: 1 }}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="add-stock-form"
            variant="primary"
            disabled={submitting}
            style={{ flex: 2 }}
          >
            {submitting ? "Saving..." : isEditing ? "Save changes" : "Add product"}
          </Button>
        </div>
      }
    >
      <form
        id="add-stock-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(12, minmax(0, 1fr))",
            columnGap: spacing[3],
            rowGap: spacing[6],
            alignItems: "start",
          }}
        >
          <FormField
            id="add-stock-name"
            label="PRODUCT NAME"
            span={12}
            error={touched ? nameError : null}
          >
            <Input
              id="add-stock-name"
              autoFocus
              autoComplete="off"
              placeholder="e.g. Oat milk"
              value={name}
              disabled={submitting}
              aria-invalid={touched && nameError ? true : undefined}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={enterFrom("add-stock-name")}
            />
          </FormField>

          <div
            style={{
              gridColumn: "span 12",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: spacing[4],
              padding: `${spacing[4]}px ${spacing[5]}px`,
              backgroundColor: colors.surfaceSunken,
              borderRadius: radius.lg,
            }}
          >
            <label htmlFor="add-stock-variants" style={{ ...textStyle("body"), color: colors.ink }}>
              Has variants
              <span style={{ ...textStyle("footnote"), color: colors.inkMuted, display: "block" }}>
                Different sizes, colors or flavors of the same product, like S / M / L.
              </span>
            </label>
            <Switch
              id="add-stock-variants"
              checked={hasVariants}
              onChange={setHasVariants}
              disabled={isEditing}
            />
          </div>

          <hr
            style={{
              gridColumn: "span 12",
              width: "100%",
              height: 0,
              marginBlock: spacing[3],
              border: "none",
              borderTop: `1px solid ${colors.border}`,
            }}
          />

          {hasVariants && !isEditing ? (
            <FormField
              id="add-stock-variant-name"
              label="FIRST VARIANT"
              span={6}
              error={touched ? variantNameError : null}
            >
              <Input
                id="add-stock-variant-name"
                autoComplete="off"
                placeholder="e.g. Large"
                value={variantName}
                disabled={submitting}
                aria-invalid={touched && variantNameError ? true : undefined}
                onChange={(event) => setVariantName(event.target.value)}
                onKeyDown={enterFrom("add-stock-variant-name")}
              />
            </FormField>
          ) : null}

          {editingVariants ? (
            <div
              style={{
                ...textStyle("footnote"),
                gridColumn: "span 12",
                color: colors.inkMuted,
              }}
            >
              Prices, SKUs, descriptions and stock for each variant are edited on the variants page.
            </div>
          ) : (
            <>
              <FormField
                id="add-stock-sku"
                label={hasVariants ? "VARIANT SKU (OPTIONAL)" : "SKU (OPTIONAL)"}
                span={hasVariants ? 6 : 12}
                error={skuMessage}
              >
                <Input
                  id="add-stock-sku"
                  autoComplete="off"
                  placeholder="Auto-generated if blank"
                  value={sku}
                  disabled={submitting}
                  aria-invalid={skuMessage ? true : undefined}
                  onChange={(event) => {
                    setSku(event.target.value);
                    setSkuError(null);
                  }}
                  onKeyDown={enterFrom("add-stock-sku")}
                />
              </FormField>

              <FormField
                id="add-stock-price"
                label="SELLING PRICE (₹)"
                span={isEditing ? 12 : 6}
                error={priceError}
              >
                <NumberInput
                  id="add-stock-price"
                  autoComplete="off"
                  placeholder="0.00"
                  value={price}
                  disabled={submitting}
                  aria-invalid={priceError ? true : undefined}
                  onChange={setPrice}
                  onKeyDown={enterFrom("add-stock-price")}
                />
              </FormField>
              {isEditing ? null : (
                <>
                  <FormField
                    id="add-stock-purchase-price"
                    label="PURCHASE PRICE (₹)"
                    span={6}
                    error={purchasePriceError}
                  >
                    <NumberInput
                      id="add-stock-purchase-price"
                      autoComplete="off"
                      placeholder="0.00"
                      value={purchasePrice}
                      disabled={submitting}
                      aria-invalid={purchasePriceError ? true : undefined}
                      onChange={setPurchasePrice}
                      onKeyDown={enterFrom("add-stock-purchase-price")}
                    />
                  </FormField>
                </>
              )}
            </>
          )}

          <UnitPicker
            id="add-stock-unit"
            span={editingVariants ? 12 : 6}
            units={units}
            onUnitsChanged={onUnitsChanged}
            value={unitId}
            onChange={setUnitId}
            canCreate={canCreateUnit}
            disabled={submitting}
            onKeyDown={enterFrom("add-stock-unit")}
          >
            {editingVariants ? (
              <span style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                Applies to every variant of this product.
              </span>
            ) : null}
          </UnitPicker>

          {editingVariants ? null : (
            <GstFields
              idPrefix="add-stock"
              value={gst}
              onChange={setGst}
              price={price}
              disabled={submitting}
              onKeyDown={enterFrom("add-stock-gst")}
            />
          )}

          {isEditing ? null : (
            <FormField
              id="add-stock-quantity"
              label="AVAILABLE QUANTITY (OPTIONAL)"
              span={12}
              error={touched ? quantityError : null}
            >
              <NumberInput
                id="add-stock-quantity"
                decimals={3}
                autoComplete="off"
                placeholder="0"
                value={quantity}
                disabled={submitting}
                aria-invalid={touched && quantityError ? true : undefined}
                onChange={setQuantity}
                onKeyDown={enterFrom("add-stock-quantity")}
              />
            </FormField>
          )}

          {hasVariants && !isEditing ? (
            <div
              style={{
                ...textStyle("footnote"),
                gridColumn: "span 12",
                color: colors.inkMuted,
                marginTop: -spacing[2],
              }}
            >
              You can add more variants after creating this product.
            </div>
          ) : null}

          {/* Splits what is sold (price, unit, stock) from how it is filed: under Available when
              adding, under Unit when editing. */}
          <hr
            style={{
              gridColumn: "span 12",
              width: "100%",
              height: 0,
              marginBlock: spacing[3],
              border: "none",
              borderTop: `1px solid ${colors.border}`,
            }}
          />

          <CategoryPicker
            idPrefix="add-stock"
            span={6}
            categories={categories}
            categoryId={categoryId}
            subcategoryId={subcategoryId}
            canCreate={canCreateCategory}
            error={touched ? categoryError : null}
            disabled={submitting}
            onCreated={onCategoryCreated}
            onChange={(next) => {
              setCategoryId(next.categoryId);
              setSubcategoryId(next.subcategoryId);
            }}
            onFieldKeyDown={enterFrom}
          />
          <HsnField
            idPrefix="add-stock"
            value={hsn}
            onChange={setHsn}
            disabled={submitting}
            onKeyDown={enterFrom("add-stock-hsn")}
          />
          {/* Each variant of a product with several keeps its own, edited on the variants page. */}
          {editingVariants ? null : (
            <FormField
              id="add-stock-description"
              label={hasVariants ? "VARIANT DESCRIPTION (OPTIONAL)" : "DESCRIPTION (OPTIONAL)"}
              span={12}
            >
              <Textarea
                id="add-stock-description"
                maxLength={DESCRIPTION_MAX}
                placeholder="Anything staff should know about it"
                value={description}
                disabled={submitting}
                onChange={(event) => setDescription(event.target.value)}
              />
            </FormField>
          )}
        </div>
      </form>
    </Sheet>
  );
}
