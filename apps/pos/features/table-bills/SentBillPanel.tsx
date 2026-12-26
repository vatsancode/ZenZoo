import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import BigButton from "../../components/BigButton";
import { useScreen } from "../../components/useScreen";
import { markItemServed, markServed } from "../../services/kitchen/kitchenStore";
import type { SavedKitchenOrder } from "../../services/local-db/kitchenOrders";
import type { SentBill } from "../../services/local-db/tableBills";
import { billChargedByHand, takeBackBill } from "../../services/table-bills/tableBillActions";
import { billLabel, type PosBill } from "../billing/bill";
import { formatRupees } from "../billing/money";
import { linesTotal } from "../billing/usePosBills";
import OrderTicket from "../kitchen/OrderTicket";
import { backAtTable, savedBill, sentLabel } from "./tableBill";

interface SentBillPanelProps {
  sent: SentBill;
  orders: SavedKitchenOrder[];
  stuck: boolean;
  /** The bill is this tablet's again. */
  onBack: (bill: PosBill) => void;
}

/**
 * In place of the cart, on a table tablet, for a bill that went to the counter. It can't be changed
 * here any more, but its food can still be served.
 */
export default function SentBillPanel({ sent, orders, stuck, onBack }: SentBillPanelProps) {
  const { colors, spacing, radius } = useTheme();
  const { short } = useScreen();
  const [busy, setBusy] = useState<"back" | "charged" | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bill = savedBill(sent.payload);
  const label = sentLabel(sent, stuck);
  const back = sent.status === "returned" || sent.status === "taken";
  const undelivered = sent.pending && stuck;
  const inKitchen = new Set(orders.flatMap((order) => order.items.map((item) => item.id)));
  const priceOf = (id: string) => {
    const line = bill.lines.find((one) => one.id === id);
    return line && linesTotal([line]);
  };

  const explanation = undelivered
    ? "No internet, so the counter can't see this bill. Tell them what to charge. It is sent by itself once the internet is back."
    : sent.pending
      ? "On its way to the counter."
      : sent.status === "open"
        ? `${sent.counterName ?? "The counter"} has this bill open. To change it, ask them to send it back.`
        : back
          ? "The counter sent this bill back. Open it to change it, then send it again."
          : "Ready to be paid at the counter. Take it back to add something.";

  async function takeBack() {
    setBusy("back");
    setError(null);
    const result = await takeBackBill(sent, backAtTable);
    setBusy(null);
    if (result.ok) onBack(savedBill(result.payload));
    else setError(result.error);
  }

  async function chargedByHand() {
    setBusy("charged");
    setError(null);
    const result = await billChargedByHand(sent);
    setBusy(null);
    if (!result.ok) setError(result.error);
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceRaised }}>
      <View style={{ gap: spacing[2], padding: spacing[4] }}>
        <Text numberOfLines={1} style={[textStyle("title3"), { color: colors.ink }]}>
          {billLabel(bill)}
        </Text>
        <Text style={[textStyle("callout"), { color: colors[label.color], fontWeight: "700" }]}>
          {label.text}
        </Text>
        <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>{explanation}</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: spacing[4],
          paddingBottom: spacing[4],
          gap: spacing[3],
        }}
      >
        {bill.lines
          .filter((line) => !inKitchen.has(line.id))
          .map((line) => (
            <View
              key={line.id}
              style={{
                flexDirection: "row",
                gap: spacing[3],
                padding: spacing[4],
                borderRadius: radius.md,
                backgroundColor: colors.surfaceSunken,
              }}
            >
              <Text style={[textStyle("body"), { color: colors.ink, minWidth: 32 }]}>
                {line.quantity} &times;
              </Text>
              <Text style={[textStyle("body"), { color: colors.ink, flex: 1, fontWeight: "600" }]}>
                {line.name}
              </Text>
              <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "700" }]}>
                {formatRupees(linesTotal([line]))}
              </Text>
            </View>
          ))}
        {[...orders].reverse().map((order) => (
          <OrderTicket
            key={order.id}
            order={order}
            stuck={stuck}
            priceOf={priceOf}
            onServed={() => void markServed(order.id)}
            onItemServed={(id) => void markItemServed(order.id, id)}
          />
        ))}
      </ScrollView>

      <View style={{ gap: spacing[3], padding: short ? spacing[3] : spacing[4] }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={[textStyle("title2"), { color: colors.ink }]}>To pay</Text>
          <Text style={[textStyle("title2"), { color: colors.ink }]}>
            {formatRupees(linesTotal(bill.lines))}
          </Text>
        </View>
        {error ? (
          <Text
            accessibilityRole="alert"
            style={[textStyle("callout"), { color: colors.danger, fontWeight: "600" }]}
          >
            {error}
          </Text>
        ) : null}
        {asking && undelivered ? (
          <>
            <Text style={[textStyle("callout"), { color: colors.ink, fontWeight: "600" }]}>
              Only if the counter typed in this bill and was paid. It is then not sent any more.
            </Text>
            <View style={{ flexDirection: "row", gap: spacing[3] }}>
              <View style={{ flex: 1 }}>
                <BigButton label="Cancel" variant="secondary" onPress={() => setAsking(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <BigButton
                  label="Yes, paid"
                  loading={busy === "charged"}
                  onPress={() => void chargedByHand()}
                />
              </View>
            </View>
          </>
        ) : undelivered ? (
          <BigButton
            label="Counter charged it"
            variant="secondary"
            onPress={() => setAsking(true)}
          />
        ) : sent.status === "open" && !sent.pending ? null : (
          <BigButton
            label={back ? "Open bill" : "Take back"}
            variant={back ? "primary" : "secondary"}
            loading={busy === "back"}
            onPress={() => void takeBack()}
          />
        )}
      </View>
    </View>
  );
}
