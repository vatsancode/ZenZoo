import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { Pressable, ScrollView, Text, View } from "react-native";
import MenuIcon from "../../components/MenuIcon";
import { useScreen } from "../../components/useScreen";
import UploadStatus from "../upload/UploadStatus";
import { billLabel, type PosBill } from "./bill";
import { formatRupees } from "./money";
import type { QrOrder } from "./qrOrders";
import { linesTotal, qrOrderTotal } from "./usePosBills";
import {
  billLabelFrom,
  openOrdersOf,
  type KitchenLabel,
  type ServingBill,
} from "../kitchen/kitchenView";
import { useKitchen } from "../kitchen/useKitchen";

interface OrderChipsProps {
  bills: PosBill[];
  activeId: string;
  /** Paid bills whose food is still to be served, after the open ones. */
  serving: ServingBill[];
  onServing: (billId: string) => void;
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
  serving,
  onServing,
  newQrOrders,
  onNew,
  onMenu,
  onSwitch,
  onOpenQr,
}: OrderChipsProps) {
  const { colors, spacing, radius } = useTheme();
  const { phone, short } = useScreen();
  const height = short ? 48 : phone ? 56 : 64;
  const { orders, stuck } = useKitchen();

  const chips = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={phone ? { flexGrow: 0 } : { flex: 1 }}
      contentContainerStyle={{
        paddingLeft: phone ? spacing[4] : 0,
        paddingRight: spacing[4],
        gap: spacing[2],
      }}
    >
      {bills.map((bill) => {
        const active = bill.id === activeId;
        const itemCount = bill.lines.reduce((sum, line) => sum + line.quantity, 0);
        const status = billLabelFrom(openOrdersOf(orders, bill.id), stuck);
        const total = formatRupees(linesTotal(bill.lines));
        return (
          <BillChip
            key={bill.id}
            name={billLabel(bill)}
            detail={
              status
                ? total
                : itemCount === 0
                  ? "Empty"
                  : `${itemCount} ${itemCount === 1 ? "item" : "items"} · ${total}`
            }
            status={status}
            active={active}
            height={height}
            onPress={() => onSwitch(bill.id)}
          />
        );
      })}

      {serving.map((bill) => (
        <BillChip
          key={bill.billId}
          name={bill.name}
          detail={bill.paid ? "Paid" : "To serve"}
          status={billLabelFrom(bill.orders, stuck)}
          active={bill.billId === activeId}
          height={height}
          onPress={() => onServing(bill.billId)}
        />
      ))}

      {newQrOrders.map((order) => (
        <Pressable
          key={order.id}
          onPress={() => onOpenQr(order.id)}
          accessibilityRole="button"
          accessibilityLabel={`Open QR order for ${order.table}`}
          style={{
            height,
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
  );

  return (
    <View style={{ gap: spacing[2] }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingTop: short ? spacing[2] : spacing[3],
          paddingLeft: spacing[4],
          paddingRight: phone ? spacing[4] : 0,
          gap: spacing[2],
        }}
      >
        <Pressable
          onPress={onMenu}
          accessibilityRole="button"
          accessibilityLabel="Open menu"
          style={({ pressed }) => ({
            width: height,
            height,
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
            marginLeft: phone ? "auto" : 0,
            height,
            paddingHorizontal: phone || short ? spacing[4] : spacing[6],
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

        {phone ? null : chips}
      </View>

      {/* An upright phone has no room beside the buttons: the chips get their own line. */}
      {phone ? chips : null}
    </View>
  );
}

function BillChip({
  name,
  detail,
  status,
  active,
  height,
  onPress,
}: {
  name: string;
  detail: string;
  /** How far the kitchen is, when it has something of this bill. */
  status: KitchenLabel | null;
  active: boolean;
  height: number;
  onPress: () => void;
}) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={{
        height,
        minWidth: 120,
        maxWidth: 240,
        paddingHorizontal: spacing[5],
        borderRadius: radius.md,
        justifyContent: "center",
        backgroundColor: active ? colors.ink : colors.surfaceSunken,
      }}
    >
      <Text
        numberOfLines={1}
        style={[
          textStyle("callout"),
          { color: active ? colors.surfaceCanvas : colors.ink, fontWeight: "700" },
        ]}
      >
        {name}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[2] }}>
        {status ? (
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: radius.full,
              backgroundColor: colors[status.color],
            }}
          />
        ) : null}
        <Text
          numberOfLines={1}
          style={[
            textStyle("caption"),
            { flexShrink: 1, color: active ? colors.surfaceCanvas : colors.inkMuted },
          ]}
        >
          {status ? `${status.text} · ${detail}` : detail}
        </Text>
      </View>
    </Pressable>
  );
}
