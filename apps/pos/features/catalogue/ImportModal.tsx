import { useTheme } from "@zenzoo/design-tokens";
import { Button, Input, textStyle } from "@zenzoo/ui-native";
import { useEffect, useMemo, useState } from "react";
import { Modal, ScrollView, Text, View } from "react-native";
import CheckBox from "../../components/CheckBox";
import { formatRupees } from "../billing/money";
import { categoryLabel, type InventoryItem } from "./catalogueData";

interface ImportModalProps {
  open: boolean;
  inventory: InventoryItem[];
  onClose: () => void;
  /** Called with the ids to import; resolves how many were added. */
  onImport: (ids: string[]) => void;
}

/** Picks inventory products that aren't in the catalogue yet and adds them. */
export default function ImportModal({ open, inventory, onClose, onImport }: ImportModalProps) {
  const { colors, spacing, radius, elevation } = useTheme();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [keepImporting, setKeepImporting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelected(new Set());
    setKeepImporting(false);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inventory.filter(
      (item) =>
        !q ||
        item.name.toLowerCase().includes(q) ||
        categoryLabel(item.categoryId).toLowerCase().includes(q),
    );
  }, [inventory, query]);

  // With "keep importing" on, everything comes in - the list just shows what that will be, locked.
  const picked = keepImporting ? new Set(inventory.map((item) => item.id)) : selected;
  const pickedInView = filtered.filter((item) => picked.has(item.id)).length;
  const allState: boolean | "mixed" =
    filtered.length > 0 && pickedInView === filtered.length
      ? true
      : pickedInView > 0
        ? "mixed"
        : false;

  function toggle(id: string, on: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleAll(on: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      for (const item of filtered) {
        if (on) next.add(item.id);
        else next.delete(item.id);
      }
      return next;
    });
  }

  const submitLabel =
    picked.size === 0
      ? "Import"
      : `${keepImporting ? "Import all" : "Import"} ${picked.size} ${picked.size === 1 ? "item" : "items"}`;

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: spacing[5],
          backgroundColor: "rgba(0, 0, 0, 0.4)",
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 580,
            maxHeight: "94%",
            gap: spacing[4],
            padding: spacing[6],
            borderRadius: radius.md,
            backgroundColor: colors.surfaceRaised,
            ...elevation.lg.native,
          }}
        >
          <View style={{ gap: spacing[1] }}>
            <Text style={[textStyle("title3"), { color: colors.ink }]}>Import from inventory</Text>
            <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
              Pick the stock items to list in the catalogue. They keep their selling price.
            </Text>
          </View>

          <Input
            placeholder="Search name, category..."
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            style={{ height: 52, borderRadius: radius.md }}
          />

          <View
            style={{
              paddingHorizontal: spacing[4],
              borderRadius: radius.md,
              backgroundColor: colors.surfaceSunken,
            }}
          >
            <CheckBox checked={keepImporting} onChange={setKeepImporting}>
              <View style={{ flex: 1, paddingVertical: spacing[2] }}>
                <Text style={[textStyle("body"), { color: colors.ink }]}>
                  Keep importing all new inventory items
                </Text>
                <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
                  Anything added to inventory later shows up in the catalogue on its own.
                </Text>
              </View>
            </CheckBox>
          </View>

          <View
            style={{
              flexShrink: 1,
              borderWidth: 1,
              borderColor: colors.inkFaint,
              borderRadius: radius.md,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingHorizontal: spacing[4],
                borderBottomWidth: 1,
                borderBottomColor: colors.inkFaint,
              }}
            >
              <CheckBox
                checked={allState}
                onChange={toggleAll}
                disabled={keepImporting || filtered.length === 0}
              >
                <Text style={[textStyle("body"), { color: colors.ink }]}>Select all</Text>
              </CheckBox>
              <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
                {keepImporting
                  ? "All items will be imported"
                  : selected.size > 0
                    ? `${selected.size} selected`
                    : `${inventory.length} not in the catalogue`}
              </Text>
            </View>

            <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
              {inventory.length === 0 ? (
                <Empty>Everything in inventory is already in the catalogue.</Empty>
              ) : filtered.length === 0 ? (
                <Empty>No items match.</Empty>
              ) : (
                filtered.map((item, index) => (
                  <View
                    key={item.id}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: spacing[3],
                      paddingHorizontal: spacing[4],
                      borderTopWidth: index === 0 ? 0 : 1,
                      borderTopColor: colors.inkFaint,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <CheckBox
                        checked={picked.has(item.id)}
                        disabled={keepImporting}
                        onChange={(on) => toggle(item.id, on)}
                      >
                        <View style={{ flex: 1, paddingVertical: spacing[2] }}>
                          <Text style={[textStyle("body"), { color: colors.ink }]}>{item.name}</Text>
                          <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
                            {categoryLabel(item.categoryId)}
                          </Text>
                        </View>
                      </CheckBox>
                    </View>
                    <Text style={[textStyle("callout"), { color: colors.ink }]}>
                      {item.price === null
                        ? "No price"
                        : item.variantCount > 1
                          ? `from ${formatRupees(item.price)}`
                          : formatRupees(item.price)}
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>

          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: spacing[3] }}>
            <Button label="Cancel" variant="secondary" onPress={onClose} />
            <Button
              label={submitLabel}
              disabled={picked.size === 0}
              onPress={() => onImport([...picked])}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Empty({ children }: { children: string }) {
  const { colors, spacing } = useTheme();
  return (
    <Text style={[textStyle("callout"), { color: colors.inkMuted, padding: spacing[6] }]}>
      {children}
    </Text>
  );
}
