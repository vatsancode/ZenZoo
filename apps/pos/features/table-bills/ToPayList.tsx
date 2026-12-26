import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import BigButton from "../../components/BigButton";
import { useScreen } from "../../components/useScreen";
import { openTableBill } from "../../services/table-bills/tableBillActions";
import type { TableBill } from "../../services/table-bills/tableBillStore";
import type { PosBill } from "../billing/bill";
import { formatRupees } from "../billing/money";
import { linesTotal } from "../billing/usePosBills";
import { atCounter, savedBill } from "./tableBill";

interface ToPayListProps {
  bills: TableBill[];
  /** The server can't be reached, so nothing here can be opened. */
  stuck: boolean;
  onOpened: (bill: PosBill) => void;
  onClose: () => void;
}

/** On the counter till: the bills the table tablets sent, oldest first. */
export default function ToPayList({ bills, stuck, onOpened, onClose }: ToPayListProps) {
  const { colors, spacing, radius, elevation } = useTheme();
  const { height, short, insets } = useScreen();
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function open(bill: TableBill) {
    if (opening) return;
    setOpening(bill.id);
    setError(null);
    const result = await openTableBill(bill.id, atCounter);
    setOpening(null);
    if (result.ok) onOpened(savedBill(result.payload));
    else setError(result.error);
  }

  const message = error ?? (stuck ? "No internet. Table bills can't be opened right now." : null);

  // Closing waits for a bill that is being opened, so it can't open behind the cashier's back.
  const close = () => {
    if (!opening) onClose();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingTop: spacing[4] + insets.top,
          paddingBottom: spacing[4] + insets.bottom,
          paddingLeft: spacing[4] + insets.left,
          paddingRight: spacing[4] + insets.right,
          backgroundColor: "rgba(0, 0, 0, 0.4)",
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 640,
            maxHeight: Math.min(height - spacing[8], 720),
            borderRadius: radius.md,
            overflow: "hidden",
            backgroundColor: colors.surfaceRaised,
            ...elevation.lg.native,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: spacing[5],
              paddingVertical: short ? spacing[2] : spacing[4],
              borderBottomWidth: 1,
              borderBottomColor: colors.inkFaint,
            }}
          >
            <Text style={[textStyle(short ? "title3" : "title2"), { color: colors.ink, flex: 1 }]}>
              To pay
            </Text>
            <Pressable
              onPress={close}
              accessibilityRole="button"
              style={({ pressed }) => ({
                minHeight: 48,
                paddingHorizontal: spacing[5],
                borderRadius: radius.md,
                justifyContent: "center",
                backgroundColor: colors.surfaceSunken,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>
                Close
              </Text>
            </Pressable>
          </View>

          <ScrollView
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={{ padding: spacing[4], gap: spacing[3] }}
          >
            {message ? (
              <Text
                accessibilityRole="alert"
                style={[textStyle("body"), { color: colors.danger, fontWeight: "600" }]}
              >
                {message}
              </Text>
            ) : null}
            {bills.length === 0 ? (
              <Text style={[textStyle("body"), { color: colors.inkMuted }]}>
                No table is waiting to pay.
              </Text>
            ) : null}
            {bills.map((bill) => {
              const count = bill.lines.reduce((sum, line) => sum + line.quantity, 0);
              return (
                <View
                  key={bill.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing[4],
                    padding: spacing[4],
                    borderRadius: radius.md,
                    backgroundColor: colors.surfaceSunken,
                  }}
                >
                  <View style={{ flex: 1, gap: spacing[1] }}>
                    <Text numberOfLines={1} style={[textStyle("title3"), { color: colors.ink }]}>
                      {bill.name}
                    </Text>
                    <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
                      {formatRupees(linesTotal(bill.lines))} &middot; {count}{" "}
                      {count === 1 ? "item" : "items"} &middot; {bill.table.name}
                    </Text>
                  </View>
                  {bill.counter ? (
                    <Text
                      style={[textStyle("callout"), { color: colors.inkMuted, fontWeight: "600" }]}
                    >
                      Open on {bill.counter.name}
                    </Text>
                  ) : (
                    <View style={{ width: 120 }}>
                      <BigButton
                        label="Open"
                        size="small"
                        loading={opening === bill.id}
                        disabled={opening !== null}
                        onPress={() => void open(bill)}
                      />
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
