"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, Input, NumberInput, Sheet } from "@zenzoo/ui-web";
import { useEffect, useState, type KeyboardEvent } from "react";
import { unitOptions, type Unit } from "../features/settings/units";
import { priceProblem, toPrice } from "../features/stocks/stock-validation";
import type { CategoryResponse } from "../lib/catalogue";
import type { CreateProductInput } from "../lib/realProducts";
import CategoryPicker from "./CategoryPicker";
import FormField from "./FormField";
import GstFields, { HsnField, NO_GST, gstPayload, gstProblem } from "./GstFields";
import { hsnProblem } from "@zenzoo/pricing";
import { useSingleFlight } from "../lib/useSingleFlight";
import UnitPicker from "./UnitPicker";

interface AddProductSheetProps {
  open: boolean;
  /** Names of products already in the catalogue, so a name can't be used twice. */
  existingNames: string[];
  /** Every unit of the shop, switched-off ones included - fetched by the caller, live. */
  units: Unit[];
  /** The new list, after a unit was added or switched on from here. */
  onUnitsChanged: (units: Unit[]) => void;
  /** This store's full category tree, flat - fetched by the caller, live. */
  categories: CategoryResponse[];
  /**
   * Offers "Add new category" / "Add new subcategory" - pass the Settings edit check, since
   * creating a category is a Settings write. A new one is saved as soon as it is named and
   * handed to `onCategoryCreated`, which must add it to `categories`.
   */
  canCreateCategory: boolean;
  onCategoryCreated: (row: CategoryResponse) => void;
  /**
   * Offers "Add new unit" - pass the Settings edit check, since creating a unit is a Settings
   * write.
   */
  canCreateUnit?: boolean;
  onClose: () => void;
  /** Returns the SKU that clashed and why, or null on success. May be async. */
  onSubmit: (
    input: CreateProductInput,
  ) => { sku: string; error: string } | null | Promise<{ sku: string; error: string } | null>;
}

// Enter moves to the next field, or saves from the last one.
const ORDER = [
  "product-name",
  "product-sku",
  "product-price",
  "product-unit",
  "product-gst",
  "product-category",
  "product-subcategory",
  "product-hsn",
];

function focusField(id: string) {
  document.getElementById(id)?.focus();
}

/**
 * Creates a brand-new product directly from wherever a new one is needed
 * mid-flow (right now: picking products for a purchase) - no quantity
 * field, unlike VariantSheet, since stock here comes from the purchase
 * line itself, not from a starting "available" count.
 */
export default function AddProductSheet({
  open,
  existingNames,
  units,
  onUnitsChanged,
  categories,
  canCreateCategory,
  onCategoryCreated,
  canCreateUnit = false,
  onClose,
  onSubmit,
}: AddProductSheetProps) {
  const { spacing } = useTheme();

  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [unitId, setUnitId] = useState("");
  const [price, setPrice] = useState("");
  const [gst, setGst] = useState(NO_GST);
  const [hsn, setHsn] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState("");
  const [skuError, setSkuError] = useState<{ sku: string; message: string } | null>(null);
  const [touched, setTouched] = useState(false);
  const { busy: submitting, run: runSave } = useSingleFlight();

  const topLevelCategories = categories.filter((category) => category.parentId === null);

  useEffect(() => {
    if (!open) {
      setName("");
      setSku("");
      setUnitId("");
      setPrice("");
      setGst(NO_GST);
      setHsn("");
      setCategoryId("");
      setSubcategoryId("");
      setSkuError(null);
      setTouched(false);
    } else {
      setUnitId((current) => current || unitOptions(units)[0]?.value || "");
      setCategoryId((current) => {
        if (current) return current;
        const others = topLevelCategories.find(
          (category) => category.name.toLowerCase() === "others",
        );
        return others?.id ?? topLevelCategories[0]?.id ?? "";
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, units, categories]);

  const nameTaken = existingNames.some(
    (existing) => existing.trim().toLowerCase() === name.trim().toLowerCase(),
  );
  const nameError =
    name.trim() === ""
      ? "Name this product."
      : nameTaken
        ? "A product with this name already exists."
        : null;
  const priceError = priceProblem(price);
  const skuMessage =
    skuError && skuError.sku.toLowerCase() === sku.trim().toLowerCase() ? skuError.message : null;

  const valid =
    !nameError &&
    !priceError &&
    unitId !== "" &&
    categoryId !== "" &&
    !gstProblem(gst) &&
    !hsnProblem(hsn);

  function submit() {
    return runSave(async () => {
      setTouched(true);
      if (!valid) return;
      const clash = await onSubmit({
        name: name.trim(),
        sku: sku.trim() === "" ? undefined : sku.trim(),
        basePrice: toPrice(price),
        ...gstPayload(gst),
        hsnCode: hsn.trim(),
        unitId,
        categoryId: subcategoryId || categoryId,
      });
      if (clash) {
        setSkuError({ sku: clash.sku, message: clash.error });
        focusField("product-sku");
      }
    });
  }

  function enterFrom(id: string) {
    return (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      const next = ORDER[ORDER.indexOf(id) + 1];
      if (next) focusField(next);
      else submit();
    };
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add product"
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
            form="add-product-form"
            variant="primary"
            disabled={submitting}
            style={{ flex: 2 }}
          >
            {submitting ? "Saving..." : "Add product"}
          </Button>
        </div>
      }
    >
      <form
        id="add-product-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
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
            id="product-name"
            label="PRODUCT NAME"
            span={12}
            error={touched ? nameError : null}
          >
            <Input
              id="product-name"
              autoFocus
              autoComplete="off"
              placeholder="e.g. Basmati Rice 1kg"
              value={name}
              aria-invalid={touched && nameError ? true : undefined}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={enterFrom("product-name")}
            />
          </FormField>
          <FormField id="product-sku" label="SKU (OPTIONAL)" span={6} error={skuMessage}>
            <Input
              id="product-sku"
              autoComplete="off"
              placeholder="Auto-generated if blank"
              value={sku}
              aria-invalid={skuMessage ? true : undefined}
              onChange={(event) => {
                setSku(event.target.value);
                setSkuError(null);
              }}
              onKeyDown={enterFrom("product-sku")}
            />
          </FormField>
          <FormField id="product-price" label="SELLING PRICE (₹)" span={6} error={priceError}>
            <NumberInput
              id="product-price"
              autoComplete="off"
              placeholder="0.00"
              value={price}
              aria-invalid={priceError ? true : undefined}
              onChange={setPrice}
              onKeyDown={enterFrom("product-price")}
            />
          </FormField>
          <UnitPicker
            id="product-unit"
            span={6}
            units={units}
            onUnitsChanged={onUnitsChanged}
            value={unitId}
            onChange={setUnitId}
            canCreate={canCreateUnit}
            disabled={submitting}
            onKeyDown={enterFrom("product-unit")}
          />
          <GstFields
            idPrefix="product"
            value={gst}
            onChange={setGst}
            price={price}
            onKeyDown={enterFrom("product-gst")}
          />
          <CategoryPicker
            idPrefix="product"
            span={6}
            categories={categories}
            categoryId={categoryId}
            subcategoryId={subcategoryId}
            canCreate={canCreateCategory}
            disabled={submitting}
            onCreated={onCategoryCreated}
            onChange={(next) => {
              setCategoryId(next.categoryId);
              setSubcategoryId(next.subcategoryId);
            }}
            onFieldKeyDown={enterFrom}
          />
          <HsnField
            idPrefix="product"
            value={hsn}
            onChange={setHsn}
            onKeyDown={enterFrom("product-hsn")}
          />
        </div>
      </form>
    </Sheet>
  );
}
