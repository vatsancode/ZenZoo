import { useTheme } from "@zenzoo/design-tokens";
import { Input, textStyle } from "@zenzoo/ui-native";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useScreen } from "../../components/useScreen";
import { formatRupees } from "./money";
import { useMenu, type MenuItem, type MenuVariant } from "./menu";
import VariantPicker from "./VariantPicker";

const ALL_ID = "all";

interface MenuPanelProps {
  /** Width of the panel itself, so the grid can pick how many tiles fit. */
  width: number;
  quantityInCart: (itemId: string, variantId?: string) => number;
  onAdd: (item: MenuItem, variant?: MenuVariant) => void;
  /** An exact barcode in the search box (a scanner typing into it): true when it added an item. */
  onCode: (code: string) => boolean;
  /** Opens the scan popup (camera and connected scanners). */
  onCamera: () => void;
}

const MIN_TILE = 210;
// A phone held sideways shares its width with the cart, so its tiles are smaller.
const MIN_TILE_SHORT = 150;
const DIVIDER_OPACITY = 0.3;

export default function MenuPanel({ width, quantityInCart, onAdd, onCode, onCamera }: MenuPanelProps) {
  const { colors, spacing, radius } = useTheme();
  const { phone, short } = useScreen();
  const small = phone || short;
  const boxHeight = short ? 44 : 56;
  const menu = useMenu();
  const [categoryId, setCategoryId] = useState(ALL_ID);
  const [query, setQuery] = useState("");
  // An item with several variants waits here while the cashier picks one.
  const [picking, setPicking] = useState<MenuItem | null>(null);

  const tabs = [{ id: ALL_ID, name: "All" }, ...menu.categories.map(({ id, name }) => ({ id, name }))];
  const searching = query.trim().length > 0;
  // Disabled items are already last in each list (see menu.ts).
  const items = searching
    ? menu.all.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()))
    : categoryId === ALL_ID
      ? menu.all
      : (menu.categories.find((category) => category.id === categoryId)?.items ?? menu.all);

  const gap = spacing[3];
  const inner = width - spacing[4] * 2;
  const minTile = short ? MIN_TILE_SHORT : MIN_TILE;
  const columns = Math.max(2, Math.floor((inner + gap) / (minTile + gap)));
  const tileWidth = Math.floor((inner - gap * (columns - 1)) / columns);

  function tapItem(item: MenuItem) {
    if (item.variants.length > 1) setPicking(item);
    else onAdd(item);
  }

  function pickCategory(id: string) {
    setQuery("");
    setCategoryId(id);
  }

  return (
    <View style={{ flex: 1 }}>
      {/* Split between the order chips above and the search below. */}
      <View
        style={{
          height: 1,
          marginTop: short ? spacing[2] : phone ? spacing[3] : spacing[4],
          backgroundColor: colors.inkFaint,
          opacity: DIVIDER_OPACITY,
        }}
      />

      <View
        style={{
          paddingHorizontal: spacing[4],
          paddingTop: short ? spacing[2] : phone ? spacing[3] : spacing[4],
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[2] }}>
          <Input
            placeholder="Search items"
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
            // A scanner typing into the box ends with Enter: an exact barcode adds its item.
            onSubmitEditing={() => {
              if (onCode(query)) setQuery("");
            }}
            style={{ flex: 1, minWidth: 0, height: boxHeight, fontSize: 18, borderRadius: radius.md }}
          />
          {searching ? (
            <Pressable
              onPress={() => setQuery("")}
              accessibilityRole="button"
              style={{
                height: boxHeight,
                paddingHorizontal: small ? spacing[4] : spacing[5],
                borderRadius: radius.md,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.surfaceSunken,
              }}
            >
              <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>Clear</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={onCamera}
            accessibilityRole="button"
            accessibilityLabel="Scan barcodes"
            style={({ pressed }) => ({
              height: boxHeight,
              paddingHorizontal: small ? spacing[4] : spacing[5],
              borderRadius: radius.md,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.surfaceSunken,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>Scan</Text>
          </Pressable>
        </View>
      </View>

      <View
        style={{
          paddingTop: short ? spacing[2] : phone ? spacing[3] : spacing[4],
          paddingBottom: short ? spacing[2] : phone ? spacing[3] : spacing[5],
        }}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: spacing[4], gap: spacing[2] }}
        >
          {tabs.map((tab) => {
            const active = !searching && tab.id === categoryId;
            return (
              <Pressable
                key={tab.id}
                onPress={() => pickCategory(tab.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={{
                  height: short ? 40 : phone ? 48 : 52,
                  paddingHorizontal: small ? spacing[4] : spacing[6],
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
                  {tab.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Split between the controls above and the items below. */}
      <View style={{ height: 1, backgroundColor: colors.inkFaint, opacity: DIVIDER_OPACITY }} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: spacing[4],
          paddingVertical: short ? spacing[3] : spacing[4],
        }}
      >
        {items.length === 0 ? (
          <Text style={[textStyle("body"), { color: colors.inkMuted, paddingVertical: spacing[8] }]}>
            {searching && menu.all.length > 0
              ? `No items match "${query.trim()}".`
              : "Nothing here yet. Items are added in Admin and appear here after the next sync."}
          </Text>
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
            {items.map((item) => {
              const inCart = quantityInCart(item.id);
              return (
                <Pressable
                  key={item.id}
                  onPress={() => tapItem(item)}
                  disabled={item.disabled}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: item.disabled }}
                  accessibilityLabel={
                    item.disabled
                      ? `${item.name}, disabled in catalogue`
                      : `Add ${item.name}, ${formatRupees(item.price)}`
                  }
                  style={({ pressed }) => ({
                    width: tileWidth,
                    minHeight: short ? 96 : phone ? 128 : 144,
                    padding: short ? spacing[3] : phone ? spacing[4] : spacing[5],
                    gap: small ? spacing[2] : 0,
                    borderRadius: radius.md,
                    justifyContent: "space-between",
                    backgroundColor: colors.surfaceSunken,
                    borderWidth: 2,
                    borderColor: inCart > 0 && !item.disabled ? colors.accent : "transparent",
                    opacity: item.disabled ? 0.5 : pressed ? 0.7 : 1,
                  })}
                >
                  <View style={{ gap: spacing[1] }}>
                    <Text
                      style={[
                        textStyle(small ? "headline" : "title3"),
                        { color: colors.ink, fontWeight: "600" },
                      ]}
                    >
                      {item.name}
                    </Text>
                    {item.disabled ? (
                      <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
                        Disabled in catalogue
                      </Text>
                    ) : null}
                  </View>
                  <View
                    style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
                  >
                    <Text style={[textStyle("body"), { color: colors.inkMuted }]}>
                      {item.variants.length > 1
                        ? `from ${formatRupees(item.price)}`
                        : formatRupees(item.price)}
                    </Text>
                    {item.disabled ? (
                      <View
                        style={{
                          paddingHorizontal: spacing[3],
                          paddingVertical: spacing[1],
                          borderRadius: radius.full,
                          backgroundColor: colors.inkFaint,
                        }}
                      >
                        <Text
                          style={[textStyle("caption"), { color: colors.surfaceCanvas, fontWeight: "700" }]}
                        >
                          DISABLED
                        </Text>
                      </View>
                    ) : inCart > 0 ? (
                      <Text style={[textStyle("body"), { color: colors.accent, fontWeight: "700" }]}>
                        x{inCart}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
      <VariantPicker
        item={picking}
        quantityInCart={(variantId) => (picking ? quantityInCart(picking.id, variantId) : 0)}
        // Stays open so several variants of the same item can be added; closes on Close or a tap outside.
        onPick={(item, variant) => onAdd(item, variant)}
        onClose={() => setPicking(null)}
      />
    </View>
  );
}
