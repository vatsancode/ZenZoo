import { useTheme } from "@zenzoo/design-tokens";
import { Button, Input, Modal, textStyle } from "@zenzoo/ui-native";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import MenuIcon from "../../components/MenuIcon";
import SelectField from "../../components/SelectField";
import SideMenu from "../../components/SideMenu";
import { useToast } from "../../components/Toast";
import {
  KIND_LABEL,
  type CatalogueItem,
  type CatalogueKind,
} from "./catalogueData";
import CatalogueTable from "./CatalogueTable";
import ImportModal from "./ImportModal";
import ItemSheet from "./ItemSheet";
import { useCatalogue } from "./useCatalogue";

const WIDE_BREAKPOINT = 900;
const ALL = "";
const PAGE_SIZES = [10, 25, 50];

type KindTab = "all" | CatalogueKind;

/** What the till may sell. Same structure as the admin's Catalogue page. */
export default function CatalogueScreen() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;
  const catalogue = useCatalogue();
  const toast = useToast();

  const [menuOpen, setMenuOpen] = useState(false);
  const [kind, setKind] = useState<KindTab>("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(ALL);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [editing, setEditing] = useState<CatalogueItem | "new" | null>(null);
  const [deleting, setDeleting] = useState<CatalogueItem | null>(null);
  const [importing, setImporting] = useState(false);

  const counts = useMemo(() => {
    const result: Record<CatalogueKind, number> = { made_to_order: 0, product: 0 };
    for (const item of catalogue.items) result[item.kind] += 1;
    return result;
  }, [catalogue.items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalogue.items.filter((item) => {
      if (category !== ALL && item.categoryId !== category) return false;
      if (kind !== "all" && item.kind !== kind) return false;
      if (!q) return true;
      // Match the label the table shows ("Packaged › Drinks"), so the parent category finds it too.
      return (
        item.name.toLowerCase().includes(q) ||
        catalogue.categoryLabel(item.categoryId).toLowerCase().includes(q)
      );
    });
  }, [catalogue, query, category, kind]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const categoryOptions = [
    { value: ALL, label: "All categories" },
    ...catalogue.categories
      .map((row) => ({ value: row.id, label: catalogue.categoryLabel(row.id) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  ];

  const tabs: { id: KindTab; label: string }[] = [
    { id: "all", label: `All (${catalogue.items.length})` },
    { id: "made_to_order", label: `${KIND_LABEL.made_to_order} (${counts.made_to_order})` },
    { id: "product", label: `${KIND_LABEL.product} (${counts.product})` },
  ];

  function handleSave(
    input: Parameters<typeof catalogue.addItem>[0],
    existingId: string | null,
  ) {
    if (existingId === null) {
      catalogue.addItem(input);
      toast.show(`${input.name} added to the catalogue.`, { tone: "success" });
      // The list is A-Z, so the new item may be on any page: clear the filters.
      setQuery("");
      setCategory(ALL);
      setKind("all");
      setPage(1);
    } else {
      catalogue.editItem(existingId, input);
      toast.show(`${input.name} updated.`, { tone: "success" });
    }
    setEditing(null);
  }

  function confirmDelete() {
    if (!deleting) return;
    catalogue.removeItem(deleting.id);
    toast.show(
      deleting.kind === "product"
        ? `${deleting.name} removed from the catalogue.`
        : `${deleting.name} deleted.`,
    );
    setDeleting(null);
  }

  const emptyMessage =
    catalogue.items.length === 0
      ? "Nothing here yet. Add a made-to-order item, or import products from inventory."
      : kind === "made_to_order" && counts.made_to_order === 0
        ? "No made-to-order items yet. Add anything you make fresh to order."
        : kind === "product" && counts.product === 0
          ? "No inventory products here yet. Use Import from inventory to add them."
          : "No items match.";

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceCanvas }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: wide ? spacing[8] : spacing[4], gap: spacing[5] }}
      >
        {/* Header: hamburger and title */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[4] }}>
          <Pressable
            onPress={() => setMenuOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            style={({ pressed }) => ({
              width: 56,
              height: 56,
              borderRadius: radius.md,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.surfaceSunken,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <MenuIcon color={colors.ink} />
          </Pressable>
          <Text style={[textStyle("title1"), { color: colors.ink }]}>Catalogue</Text>
        </View>

        {/* Type tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing[6] }}
        >
          {tabs.map((tab) => {
            const active = kind === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => {
                  setKind(tab.id);
                  setPage(1);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={{
                  minHeight: 48,
                  justifyContent: "center",
                  borderBottomWidth: 3,
                  borderBottomColor: active ? colors.accent : "transparent",
                }}
              >
                <Text
                  style={[
                    textStyle("body"),
                    { color: active ? colors.ink : colors.inkMuted, fontWeight: "700" },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Search, category filter, and actions */}
        <View
          style={{
            flexDirection: wide ? "row" : "column",
            alignItems: wide ? "center" : "stretch",
            justifyContent: "space-between",
            gap: spacing[3],
          }}
        >
          <View
            style={{
              flex: wide ? 1 : undefined,
              flexDirection: wide ? "row" : "column",
              gap: spacing[3],
            }}
          >
            <View style={{ flex: wide ? 1 : undefined, maxWidth: wide ? 380 : undefined }}>
              <Input
                placeholder="Search name, category..."
                value={query}
                onChangeText={(text) => {
                  setQuery(text);
                  setPage(1);
                }}
                autoCorrect={false}
                style={{ height: 56, fontSize: 18, borderRadius: radius.md }}
              />
            </View>
            <View style={{ width: wide ? 240 : undefined }}>
              <SelectField
                accessibilityLabel="Filter by category"
                options={categoryOptions}
                value={category}
                onChange={(next) => {
                  setCategory(next);
                  setPage(1);
                }}
              />
            </View>
          </View>

          <View style={{ flexDirection: "row", gap: spacing[3] }}>
            <Button label="Import from inventory" variant="secondary" onPress={() => setImporting(true)} />
            <Button label="Add item" onPress={() => setEditing("new")} />
          </View>
        </View>


        {filtered.length === 0 ? (
          <Text style={[textStyle("callout"), { color: colors.inkMuted, padding: spacing[6] }]}>
            {emptyMessage}
          </Text>
        ) : (
          <>
            <CatalogueTable
              rows={visible}
              wide={wide}
              showType={kind === "all"}
              categoryLabelOf={catalogue.categoryLabel}
              onEdit={setEditing}
              onDelete={setDeleting}
              onToggle={(item, enabled) => {
                catalogue.toggleItem(item.id, enabled);
                toast.show(
                  enabled
                    ? `${item.name} is on. It shows in billing and online orders.`
                    : `${item.name} is off. It's hidden from online orders and moves to the end of billing, marked Disabled.`,
                );
              }}
            />

            {/* Pagination */}
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: spacing[3],
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[2] }}>
                <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>Rows</Text>
                {PAGE_SIZES.map((size) => {
                  const active = size === pageSize;
                  return (
                    <Pressable
                      key={size}
                      onPress={() => {
                        setPageSize(size);
                        setPage(1);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={{
                        minWidth: 48,
                        height: 44,
                        borderRadius: radius.md,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: active ? colors.accent : colors.surfaceSunken,
                      }}
                    >
                      <Text
                        style={[
                          textStyle("callout"),
                          { color: active ? colors.onAccent : colors.ink, fontWeight: "600" },
                        ]}
                      >
                        {size}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[3] }}>
                <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
                  {(currentPage - 1) * pageSize + 1}&ndash;
                  {Math.min(currentPage * pageSize, filtered.length)} of {filtered.length}
                </Text>
                <PagerButton
                  label={"‹"}
                  description="Previous page"
                  disabled={currentPage <= 1}
                  onPress={() => setPage(currentPage - 1)}
                />
                <PagerButton
                  label={"›"}
                  description="Next page"
                  disabled={currentPage >= pageCount}
                  onPress={() => setPage(currentPage + 1)}
                />
              </View>
            </View>
          </>
        )}
      </ScrollView>

      <ItemSheet
        editing={editing}
        categories={catalogue.categories}
        onClose={() => setEditing(null)}
        onSave={handleSave}
      />

      <ImportModal
        open={importing}
        inventory={catalogue.inventory}
        onClose={() => setImporting(false)}
        onImport={(ids) => {
          const count = catalogue.importItems(ids);
          setImporting(false);
          toast.show(`${count} ${count === 1 ? "item" : "items"} imported from inventory.`, { tone: "success" });
          setPage(1);
        }}
      />

      <Modal open={deleting !== null} onClose={() => setDeleting(null)}>
        <View style={{ width: 420, maxWidth: "100%", gap: spacing[3] }}>
          <Text style={[textStyle("title3"), { color: colors.ink }]}>
            {deleting?.kind === "product" ? "Remove" : "Delete"} {deleting?.name}?
          </Text>
          <Text style={[textStyle("body"), { color: colors.inkMuted }]}>
            {deleting?.kind === "product"
              ? "It will no longer appear on the till. It stays in inventory, and you can import it again any time."
              : "It will no longer appear on the till. Past sales that included it are not changed."}
          </Text>
          <View
            style={{ flexDirection: "row", justifyContent: "flex-end", gap: spacing[3], marginTop: spacing[3] }}
          >
            <Button label="Keep it" variant="secondary" onPress={() => setDeleting(null)} />
            <Button
              label={deleting?.kind === "product" ? "Remove" : "Delete"}
              variant="danger"
              onPress={confirmDelete}
            />
          </View>
        </View>
      </Modal>

      <SideMenu open={menuOpen} onClose={() => setMenuOpen(false)} current="catalogue" />
    </View>
  );
}

function PagerButton({
  label,
  description,
  disabled,
  onPress,
}: {
  label: string;
  description: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={description}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surfaceSunken,
        opacity: disabled ? 0.35 : pressed ? 0.7 : 1,
      })}
    >
      <Text style={[textStyle("title2"), { color: colors.ink }]}>{label}</Text>
    </Pressable>
  );
}
