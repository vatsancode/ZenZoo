import { useTheme } from "@zenzoo/design-tokens";
import type { Paise } from "@zenzoo/pricing";
import { textStyle } from "@zenzoo/ui-native";
import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import BigButton from "../../components/BigButton";
import TrashIcon from "../../components/TrashIcon";
import type { KitchenItem, SavedKitchenOrder } from "../../services/local-db/kitchenOrders";
import { formatRupees } from "../billing/money";
import { orderLabel, progressOf } from "./kitchenView";

interface OrderTicketProps {
  order: SavedKitchenOrder;
  stuck: boolean;
  onServed: () => void;
  onItemServed: (itemId: string) => void;
  /** What an item costs on the bill; undefined when it isn't on it (a paid bill). */
  priceOf?: (itemId: string) => Paise | undefined;
  /** Takes an item off the order and the bill. Left out where nothing can be changed. */
  onCancel?: (itemId: string) => void;
  /** Anything else to say about an item, such as a changed price. */
  hintFor?: (itemId: string) => ReactNode;
}

/** One order sent to the kitchen: how far it is, and its items, served one by one or all at once. */
export default function OrderTicket({
  order,
  stuck,
  onServed,
  onItemServed,
  priceOf,
  onCancel,
  hintFor,
}: OrderTicketProps) {
  const { colors, spacing, radius } = useTheme();
  const [cancelling, setCancelling] = useState<string | null>(null);
  const label = orderLabel(order, stuck);
  const color = colors[label.color];
  const served = order.status === "served";
  const progress = served ? null : progressOf([order]);
  // A served item taken off the bill is no longer worth showing.
  const items = order.items.filter(
    (item) =>
      !item.cancelled && !((served || item.served) && priceOf && priceOf(item.id) === undefined),
  );
  const left = served ? [] : items.filter((item) => !item.served);
  if (items.length === 0) return null;

  return (
    <View
      style={{
        gap: spacing[3],
        padding: spacing[4],
        borderRadius: radius.md,
        borderWidth: served ? 1 : 2,
        borderColor: served ? colors.border : color,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[3],
        }}
      >
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing[2] }}>
          {served ? null : (
            <View
              style={{ width: 8, height: 8, borderRadius: radius.full, backgroundColor: color }}
            />
          )}
          <Text style={[textStyle("caption"), { color, flexShrink: 1, fontWeight: "700" }]}>
            {served ? "✓ " : ""}
            {label.text} &middot; Order {order.number}
          </Text>
        </View>
        {progress ? (
          <Text style={[textStyle("caption"), { color: colors.inkMuted }]}>{progress}</Text>
        ) : null}
      </View>

      {items.map((item) => (
        <View key={item.id} style={{ gap: spacing[2] }}>
          <ItemRow
            item={item}
            orderServed={served}
            price={priceOf?.(item.id)}
            onServe={() => {
              setCancelling(null);
              onItemServed(item.id);
            }}
            onRemove={onCancel ? () => setCancelling(item.id) : undefined}
          />
          {hintFor?.(item.id)}
          {onCancel && cancelling === item.id ? (
            <View
              style={{
                gap: spacing[3],
                padding: spacing[3],
                borderRadius: radius.md,
                backgroundColor: colors.surfaceSunken,
              }}
            >
              <Text style={[textStyle("callout"), { color: colors.ink, fontWeight: "600" }]}>
                {served || item.served
                  ? `Take ${item.name} off the bill? It was already served.`
                  : `Cancel ${item.name}? It comes off the bill and the kitchen is told.`}
              </Text>
              <View style={{ flexDirection: "row", gap: spacing[3] }}>
                <View style={{ flex: 1 }}>
                  <BigButton
                    label="Keep"
                    variant="secondary"
                    size="small"
                    onPress={() => setCancelling(null)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <BigButton
                    label={served || item.served ? "Take off" : "Cancel item"}
                    variant="danger"
                    size="small"
                    onPress={() => {
                      setCancelling(null);
                      onCancel(item.id);
                    }}
                  />
                </View>
              </View>
            </View>
          ) : null}
        </View>
      ))}

      {left.length === 0 || (left.length === 1 && left[0]?.done) ? null : (
        // Also before it is ready. The food decides: the kitchen may have forgotten to tick it.
        <Pressable
          onPress={onServed}
          accessibilityRole="button"
          style={{ alignSelf: "flex-end", minHeight: 44, justifyContent: "center" }}
        >
          <Text style={[textStyle("callout"), { color: colors.accent, fontWeight: "600" }]}>
            {left.length > 1 ? "Mark all served" : "Mark served"}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

function ItemRow({
  item,
  orderServed,
  price,
  onServe,
  onRemove,
}: {
  item: KitchenItem;
  orderServed: boolean;
  price: Paise | undefined;
  onServe: () => void;
  onRemove: (() => void) | undefined;
}) {
  const { colors, spacing, radius } = useTheme();
  const muted = orderServed || item.served;
  const ready = item.done && !muted;
  const ink = muted ? colors.inkMuted : colors.ink;
  const cooking = !muted && item.started && !item.done;
  const detail = [cooking ? "Cooking" : "", item.note].filter(Boolean).join(" · ");
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[3] }}>
      <Text style={[textStyle("body"), { color: ink, minWidth: 32, fontWeight: "700" }]}>
        {item.quantity} &times;
      </Text>
      <View style={{ flex: 1 }}>
        <Text style={[textStyle("body"), { color: ink, fontWeight: "600" }]}>{item.name}</Text>
        {item.served && !orderServed ? (
          <Text style={[textStyle("callout"), { color: colors.inkMuted, fontWeight: "600" }]}>
            ✓ Served
          </Text>
        ) : null}
        {ready ? (
          <Text style={[textStyle("callout"), { color: colors.success, fontWeight: "600" }]}>
            ✓ Ready
          </Text>
        ) : null}
        {detail ? (
          <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>{detail}</Text>
        ) : null}
      </View>
      {price === undefined ? null : (
        <Text style={[textStyle("body"), { color: ink, fontWeight: "700" }]}>
          {formatRupees(price)}
        </Text>
      )}
      {ready ? (
        // In place of the bin, so that cooked food isn't cancelled by mistake.
        <Pressable
          onPress={onServe}
          accessibilityRole="button"
          accessibilityLabel={`Serve ${item.name}`}
          style={({ pressed }) => ({
            minHeight: 44,
            paddingHorizontal: spacing[4],
            borderRadius: radius.full,
            justifyContent: "center",
            backgroundColor: colors.success,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Text style={[textStyle("callout"), { color: colors.onAccent, fontWeight: "700" }]}>
            Serve
          </Text>
        </Pressable>
      ) : onRemove ? (
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={`Cancel ${item.name}`}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: radius.md,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed ? colors.danger : "transparent",
          })}
        >
          {({ pressed }) => <TrashIcon color={pressed ? colors.onAccent : colors.inkFaint} />}
        </Pressable>
      ) : null}
    </View>
  );
}
