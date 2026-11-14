import { toPaise } from "@zenzoo/pricing";
import { useTheme } from "@zenzoo/design-tokens";
import { Button, Input, textStyle } from "@zenzoo/ui-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import SelectField from "../../components/SelectField";
import SidePanel from "../../components/SidePanel";
import {
  type CatalogueItem,
  type CatalogueItemInput,
  type Category,
  type PricingMode,
} from "./catalogueData";

interface ItemSheetProps {
  /** null = closed; an item = editing it; "new" = adding. */
  editing: CatalogueItem | "new" | null;
  categories: Category[];
  onClose: () => void;
  onSave: (input: CatalogueItemInput, existingId: string | null) => void;
}

const PRICING: { value: PricingMode; label: string }[] = [
  { value: "fixed", label: "Fixed price" },
  { value: "custom", label: "Custom per order" },
];

/** Add or edit a made-to-order item: name, category, subcategory, and how it is priced. */
export default function ItemSheet({ editing, categories, onClose, onSave }: ItemSheetProps) {
  const { colors, spacing, radius } = useTheme();
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState("");
  const [pricing, setPricing] = useState<PricingMode>("fixed");
  const [price, setPrice] = useState("");
  const [touched, setTouched] = useState(false);
  // Keeps the title and button wording steady while the panel slides out after closing.
  const lastEditing = useRef<CatalogueItem | "new" | null>(null);
  if (editing !== null) lastEditing.current = editing;
  const shown = editing ?? lastEditing.current;

  // Fill the form each time the panel opens for an item (or blank for a new one).
  useEffect(() => {
    if (editing === null) return;
    setTouched(false);
    if (editing === "new") {
      setName("");
      setCategoryId("");
      setSubcategoryId("");
      setPricing("fixed");
      setPrice("");
      return;
    }
    const current = categories.find((row) => row.id === editing.categoryId);
    setName(editing.name);
    // An item filed under a subcategory opens with its parent in Category and itself in Subcategory.
    setCategoryId(current?.parentId ?? current?.id ?? "");
    setSubcategoryId(current?.parentId ? current.id : "");
    setPricing(editing.pricing);
    setPrice(editing.price === undefined ? "" : String(editing.price / 100));
  }, [editing, categories]);

  const topLevel = categories.filter((row) => row.parentId === null);
  const children = categories.filter((row) => row.parentId === categoryId);
  const priceValue = price.trim() === "" ? 0 : Number(price);

  const problems = {
    name: name.trim() === "" ? "Enter a name." : null,
    category: categoryId === "" ? "Choose a category." : null,
    price:
      pricing === "fixed" && (Number.isNaN(priceValue) || priceValue <= 0)
        ? "Enter the price."
        : null,
  };
  const valid = Object.values(problems).every((problem) => problem === null);
  const isNew = shown === "new";

  function submit() {
    setTouched(true);
    if (!valid || editing === null) return;
    onSave(
      {
        name: name.trim(),
        categoryId: subcategoryId || categoryId,
        pricing,
        price: pricing === "fixed" ? toPaise(priceValue) : 0,
      },
      editing === "new" ? null : editing.id,
    );
  }

  return (
    <SidePanel
      open={editing !== null}
      onClose={onClose}
      title={isNew ? "Add made-to-order item" : "Edit made-to-order item"}
      footer={
        <View style={{ flexDirection: "row", gap: spacing[3] }}>
          <View style={{ flex: 1 }}>
            <Button label="Cancel" variant="secondary" onPress={onClose} />
          </View>
          <View style={{ flex: 2 }}>
            <Button label={isNew ? "Add item" : "Save changes"} onPress={submit} />
          </View>
        </View>
      }
    >
      <Field label="NAME" error={touched ? problems.name : null}>
        <Input
          autoFocus
          autoCorrect={false}
          placeholder="e.g. Cappuccino"
          maxLength={200}
          value={name}
          onChangeText={setName}
          invalid={touched && problems.name !== null}
          style={{ height: 56, fontSize: 18, borderRadius: radius.md }}
        />
      </Field>

      <Field label="CATEGORY" error={touched ? problems.category : null}>
        <SelectField
          accessibilityLabel="Category"
          placeholder="Choose a category"
          options={topLevel.map((row) => ({ value: row.id, label: row.name }))}
          value={categoryId}
          invalid={touched && problems.category !== null}
          onChange={(next) => {
            setCategoryId(next);
            setSubcategoryId("");
          }}
        />
      </Field>

      {children.length > 0 ? (
        <Field label="SUBCATEGORY (OPTIONAL)">
          <SelectField
            accessibilityLabel="Subcategory"
            placeholder="None"
            options={[{ value: "", label: "None" }, ...children.map((row) => ({ value: row.id, label: row.name }))]}
            value={subcategoryId}
            onChange={setSubcategoryId}
          />
        </Field>
      ) : null}

      <Field label="PRICING">
        <View style={{ flexDirection: "row", gap: spacing[2] }}>
          {PRICING.map((option) => {
            const active = pricing === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => setPricing(option.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={{
                  flex: 1,
                  height: 56,
                  borderRadius: radius.md,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: active ? colors.accent : colors.surfaceSunken,
                }}
              >
                <Text
                  style={[
                    textStyle("body"),
                    { color: active ? colors.onAccent : colors.ink, fontWeight: "600" },
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Field>

      {pricing === "fixed" ? (
        <Field label="PRICE (₹)" error={touched ? problems.price : null}>
          <Input
            keyboardType="decimal-pad"
            placeholder="0"
            value={price}
            onChangeText={(text) => {
              if (/^\d*\.?\d*$/.test(text)) setPrice(text);
            }}
            invalid={touched && problems.price !== null}
            style={{ height: 56, fontSize: 18, borderRadius: radius.md }}
          />
        </Field>
      ) : (
        <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
          The price is agreed with the customer for each order.
        </Text>
      )}
    </SidePanel>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | null;
  children: React.ReactNode;
}) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ gap: spacing[2] }}>
      <Text style={[textStyle("caption"), { color: colors.inkMuted }]}>{label}</Text>
      {children}
      {error ? (
        <Text style={[textStyle("footnote"), { color: colors.danger }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
