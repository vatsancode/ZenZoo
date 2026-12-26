import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { ScrollView, Text, View } from "react-native";
import Badge from "../../components/Badge";
import { markItemServed, markServed } from "../../services/kitchen/kitchenStore";
import type { ServingBill } from "./kitchenView";
import OrderTicket from "./OrderTicket";

/** In place of the cart for a bill that is already paid: only its food is left to serve. */
export default function ServingPanel({ bill, stuck }: { bill: ServingBill; stuck: boolean }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceRaised }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing[3],
          padding: spacing[4],
        }}
      >
        <Text numberOfLines={1} style={[textStyle("title3"), { color: colors.ink, flexShrink: 1 }]}>
          {bill.name}
        </Text>
        {bill.paid ? <Badge label="Paid" tone="success" /> : null}
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: spacing[4],
          paddingBottom: spacing[4],
          gap: spacing[3],
        }}
      >
        <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
          Stays here until its food is served.
        </Text>
        {[...bill.orders].reverse().map((order) => (
          <OrderTicket
            key={order.id}
            order={order}
            stuck={stuck}
            onServed={() => void markServed(order.id)}
            onItemServed={(id) => void markItemServed(order.id, id)}
          />
        ))}
      </ScrollView>
    </View>
  );
}
