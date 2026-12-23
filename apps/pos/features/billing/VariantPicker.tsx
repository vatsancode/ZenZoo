import { useTheme } from "@zenzoo/design-tokens";
import { Modal, textStyle } from "@zenzoo/ui-native";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useScreen } from "../../components/useScreen";
import { formatRupees } from "./money";
import type { MenuItem, MenuVariant } from "./menu";

interface VariantPickerProps {
  /** The item being added; null keeps the popup closed. */
  item: MenuItem | null;
  /** How many of each variant are already on the bill, so the cashier sees what's there. */
  quantityInCart: (variantId: string) => number;
  onPick: (item: MenuItem, variant: MenuVariant) => void;
  onClose: () => void;
}

/** Shown when an item with several variants is tapped: pick which one goes on the bill. */
export default function VariantPicker({ item, quantityInCart, onPick, onClose }: VariantPickerProps) {
  const { colors, spacing, radius } = useTheme();
  const { width, short } = useScreen();
  // Switched-off variants stay visible but last, like switched-off items on the grid.
  const variants = item
    ? [...item.variants.filter((v) => !v.disabled), ...item.variants.filter((v) => v.disabled)]
    : [];

  return (
    <Modal open={item !== null} onClose={onClose} animated={false}>
      {/* On an upright phone the popup takes the width there is, less its own margins. */}
      <View
        style={{
          minWidth: Math.min(320, width - spacing[4] * 2 - spacing[5] * 2),
          flexShrink: 1,
          gap: spacing[3],
        }}
      >
        <Text style={[textStyle("title3"), { color: colors.ink }]}>{item?.name}</Text>
        <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>Tap to add, as many as you need</Text>
        <ScrollView
          style={{ maxHeight: 360, flexShrink: 1 }}
          contentContainerStyle={{ gap: spacing[2] }}
        >
          {variants.map((variant) => {
            const inCart = quantityInCart(variant.id);
            return (
              <Pressable
                key={variant.id}
                disabled={variant.disabled}
                onPress={() => item && onPick(item, variant)}
                accessibilityRole="button"
                accessibilityLabel={
                  variant.disabled
                    ? `${variant.name}, disabled in catalogue`
                    : `Add ${variant.name}, ${formatRupees(variant.price)}`
                }
                accessibilityState={{ disabled: variant.disabled }}
                style={({ pressed }) => ({
                  minHeight: short ? 52 : 64,
                  paddingHorizontal: spacing[4],
                  borderRadius: radius.md,
                  borderWidth: 2,
                  borderColor: inCart > 0 && !variant.disabled ? colors.accent : "transparent",
                  backgroundColor: colors.surfaceSunken,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: spacing[3],
                  opacity: variant.disabled ? 0.5 : pressed ? 0.7 : 1,
                })}
              >
                <View style={{ flexShrink: 1 }}>
                  <Text style={[textStyle("headline"), { color: colors.ink }]}>{variant.name}</Text>
                  {variant.disabled ? (
                    <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>Disabled</Text>
                  ) : inCart > 0 ? (
                    <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
                      {inCart} on this bill
                    </Text>
                  ) : null}
                </View>
                <Text style={[textStyle("data"), { color: colors.ink }]}>
                  {formatRupees(variant.price)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          style={{ height: short ? 44 : 52, alignItems: "center", justifyContent: "center" }}
        >
          <Text style={[textStyle("callout"), { color: colors.accent, fontWeight: "600" }]}>
            Close
          </Text>
        </Pressable>
      </View>
    </Modal>
  );
}
