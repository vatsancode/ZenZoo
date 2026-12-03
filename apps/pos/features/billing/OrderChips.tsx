import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { Pressable, ScrollView, Text, View } from "react-native";
import MenuIcon from "../../components/MenuIcon";
import UploadStatus from "../upload/UploadStatus";
import { formatRupees } from "./money";
import type { QrOrder } from "./qrOrders";
import { linesTotal, qrOrderTotal, type PosBill } from "./usePosBills";

interface OrderChipsProps {
  bills: PosBill[];
  activeId: string;
  /** QR orders not yet opened as a bill. */
  newQrOrders: QrOrder[];
  onNew: () => void;
  /** Opens the sidebar. */
  onMenu: () => void;
  onSwitch: (billId: string) => void;
  onOpenQr: (orderId: string) => void;
}

/** One chip per open bill and per waiting QR order, so the cashier can jump between them. */
export default function OrderChips({
  bills,
  activeId,
  newQrOrders,
  onNew,
  onMenu,
  onSwitch,
  onOpenQr,
}: OrderChipsProps) {
  const { colors, spacing, radius } = useTheme();

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingTop: spacing[3],
        paddingLeft: spacing[4],
        gap: spacing[2],
      }}
    >
      <Pressable
        onPress={onMenu}
        accessibilityRole="button"
        accessibilityLabel="Open menu"
        style={({ pressed }) => ({
          width: 64,
          height: 64,
          borderRadius: radius.md,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.surfaceSunken,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <MenuIcon color={colors.ink} />
      </Pressable>

      {/* Sales still on their way to the server; hidden when all have arrived. */}
      <UploadStatus />

      {/* Stays put while the chips beside it scroll. */}
      <Pressable
        onPress={onNew}
        accessibilityRole="button"
        style={{
          height: 64,
          paddingHorizontal: spacing[6],
          borderRadius: radius.md,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.accent,
        }}
      >
        <Text style={[textStyle("body"), { color: colors.onAccent, fontWeight: "700" }]}>
          + New bill
        </Text>
      </Pressable>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingRight: spacing[4], gap: spacing[2] }}
      >
        {bills.map((bill) => {
          const active = bill.id === activeId;
          const itemCount = bill.lines.reduce((sum, line) => sum + line.quantity, 0);
          return (
            <Pressable
              key={bill.id}
              onPress={() => onSwitch(bill.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={{
                height: 64,
                minWidth: 120,
                paddingHorizontal: spacing[5],
                borderRadius: radius.md,
                justifyContent: "center",
                backgroundColor: active ? colors.ink : colors.surfaceSunken,
              }}
            >
              <Text
                style={[
                  textStyle("callout"),
                  { color: active ? colors.surfaceCanvas : colors.ink, fontWeight: "700" },
                ]}
              >
                {bill.label}
              </Text>
              <Text
                style={[
                  textStyle("caption"),
                  { color: active ? colors.surfaceCanvas : colors.inkMuted },
                ]}
              >
                {itemCount === 0
                  ? "Empty"
                  : `${itemCount} ${itemCount === 1 ? "item" : "items"} · ${formatRupees(linesTotal(bill.lines))}`}
              </Text>
            </Pressable>
          );
        })}

        {newQrOrders.map((order) => (
          <Pressable
            key={order.id}
            onPress={() => onOpenQr(order.id)}
            accessibilityRole="button"
            accessibilityLabel={`Open QR order for ${order.table}`}
            style={{
              height: 64,
              minWidth: 140,
              paddingHorizontal: spacing[5],
              borderRadius: radius.md,
              justifyContent: "center",
              borderWidth: 2,
              borderColor: colors.accent,
              backgroundColor: colors.surfaceCanvas,
            }}
          >
            <Text style={[textStyle("callout"), { color: colors.ink, fontWeight: "700" }]}>
              QR &middot; {order.table}
            </Text>
            <Text style={[textStyle("caption"), { color: colors.accent, fontWeight: "600" }]}>
              NEW &middot; {formatRupees(qrOrderTotal(order))}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
