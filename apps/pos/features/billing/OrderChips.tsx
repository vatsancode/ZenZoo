import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { useEffect, useRef } from "react";
import { Animated, Pressable, ScrollView, Text, View } from "react-native";
import MenuIcon from "../../components/MenuIcon";
import { useScreen } from "../../components/useScreen";
import UploadStatus from "../upload/UploadStatus";
import { billLabel, type PosBill } from "./bill";
import { formatRupees } from "./money";
import type { QrOrder } from "./qrOrders";
import type { BillPulse } from "./useNewBillCue";
import { linesTotal, qrOrderTotal } from "./usePosBills";
import { usePulse } from "./usePulse";
import {
  billLabelFrom,
  openOrdersOf,
  type KitchenLabel,
  type ServingBill,
} from "../kitchen/kitchenView";
import { useKitchen } from "../kitchen/useKitchen";
import type { SentBill } from "../../services/local-db/tableBills";
import { savedBill, sentLabel } from "../table-bills/tableBill";
import { useTableBills } from "../table-bills/useTableBills";

interface OrderChipsProps {
  bills: PosBill[];
  /** On a table tablet: bills that are at the counter, or on their way. */
  sent: SentBill[];
  /** On a till with table tablets: opens the list of bills they sent. */
  onToPay: () => void;
  activeId: string;
  /** Paid bills whose food is still to be served, after the open ones. */
  serving: ServingBill[];
  /** Opens a paid or sent bill. */
  onServing: (billId: string) => void;
  /** QR orders not yet opened as a bill. */
  newQrOrders: QrOrder[];
  /** The tab to point out, after a tap on "New bill" that led to a bill already open. */
  pulse: BillPulse | null;
  onNew: () => void;
  /** Opens the sidebar. */
  onMenu: () => void;
  onSwitch: (billId: string) => void;
  onOpenQr: (orderId: string) => void;
}

/** One chip per open bill and per waiting QR order, so the cashier can jump between them. */
export default function OrderChips({
  bills,
  sent,
  onToPay,
  activeId,
  serving,
  onServing,
  newQrOrders,
  pulse,
  onNew,
  onMenu,
  onSwitch,
  onOpenQr,
}: OrderChipsProps) {
  const { colors, spacing, radius } = useTheme();
  const { phone, short } = useScreen();
  const height = short ? 48 : phone ? 56 : 64;
  const { orders, stuck } = useKitchen();
  const tables = useTableBills();
  const waitingToPay = tables.toPay.filter((bill) => !bill.counter).length;
  const scroller = useRef<ScrollView>(null);
  const chipStarts = useRef(new Map<string, number>());

  const scrolledFor = useRef(pulse);
  useEffect(() => {
    if (pulse === scrolledFor.current) return;
    scrolledFor.current = pulse;
    const start = pulse ? chipStarts.current.get(pulse.billId) : undefined;
    if (start === undefined) return;
    scroller.current?.scrollTo({ x: Math.max(0, start - spacing[4]), animated: true });
  }, [pulse, spacing]);

  const chips = (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      // The margin and the padding cancel out: room for a pulsing tab, which would be cut off.
      style={[
        { marginVertical: -spacing[1] },
        phone ? { flexGrow: 0 } : { flex: 1, marginLeft: -spacing[1] },
      ]}
      contentContainerStyle={{
        paddingVertical: spacing[1],
        paddingLeft: phone ? spacing[4] : spacing[1],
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
            pulses={pulse?.billId === bill.id ? pulse.count : 0}
            onStart={(x) => chipStarts.current.set(bill.id, x)}
            onPress={() => onSwitch(bill.id)}
          />
        );
      })}

      {sent.map((bill) => {
        const whole = savedBill(bill.payload);
        const kitchen = billLabelFrom(openOrdersOf(orders, bill.id), stuck);
        const where = sentLabel(bill, stuck);
        // Food that is ready can't wait, wherever its bill is.
        const status = kitchen?.color === "success" && !stuck ? kitchen : where;
        return (
          <BillChip
            key={bill.id}
            name={billLabel(whole)}
            detail={formatRupees(linesTotal(whole.lines))}
            status={status}
            active={bill.id === activeId}
            height={height}
            onPress={() => onServing(bill.id)}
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

        {tables.inUse && !tables.table ? (
          <Pressable
            onPress={onToPay}
            accessibilityRole="button"
            accessibilityLabel={`Bills from the tables waiting to be paid: ${waitingToPay}`}
            style={({ pressed }) => ({
              height,
              paddingHorizontal: phone || short ? spacing[3] : spacing[5],
              borderRadius: radius.md,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: waitingToPay > 0 ? colors.success : colors.surfaceSunken,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text
              style={[
                textStyle("body"),
                {
                  color: waitingToPay > 0 ? colors.onAccent : colors.inkMuted,
                  fontWeight: "700",
                },
              ]}
            >
              {waitingToPay > 0 ? `To pay ${waitingToPay}` : "To pay"}
            </Text>
          </Pressable>
        ) : null}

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
  pulses = 0,
  onStart,
  onPress,
}: {
  name: string;
  detail: string;
  /** How far the kitchen is, when it has something of this bill. */
  status: KitchenLabel | null;
  active: boolean;
  height: number;
  /** Goes up each time the tab should pulse. */
  pulses?: number;
  /** Where the tab begins in the row, to scroll to it. */
  onStart?: (x: number) => void;
  onPress: () => void;
}) {
  const { colors, spacing, radius } = useTheme();
  const scale = usePulse(pulses);
  return (
    <Animated.View
      onLayout={(event) => onStart?.(event.nativeEvent.layout.x)}
      style={{ transform: [{ scale }] }}
    >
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
    </Animated.View>
  );
}
