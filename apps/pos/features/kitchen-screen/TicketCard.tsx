import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { Pressable, Text, View } from "react-native";
import BigButton from "../../components/BigButton";
import type { KitchenItem } from "../../services/local-db/kitchenOrders";
import { LATE_AFTER_MIN, waitLabel, type Ticket } from "../../services/kitchen/boardRules";
import { changeOrder } from "../../services/kitchen/kitchenBoard";

/** One order as the cook sees it: its dishes, how long it has waited, and the next step. */
export default function TicketCard({ ticket, minutes }: { ticket: Ticket; minutes: number }) {
  const { colors, spacing, radius } = useTheme();
  const { order, column, items, elsewhere, cancelled } = ticket;
  const live = items.filter((item) => !item.cancelled);
  const done = live.filter((item) => item.done).length;
  const late = column !== "ready" && !cancelled && minutes >= LATE_AFTER_MIN;
  const about = [
    `Order ${order.number}`,
    done > 0 && done < live.length ? `${done} of ${live.length} ready` : "",
    order.paid ? "Paid" : "",
  ].filter(Boolean);
  const itemIds = live.map((item) => item.id);

  return (
    <View
      style={{
        gap: spacing[4],
        padding: spacing[4],
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceRaised,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing[3] }}>
        <View style={{ flex: 1 }}>
          <Text style={[textStyle("title2"), { color: colors.ink }]}>{order.billName}</Text>
          <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
            {about.join(" · ")}
          </Text>
        </View>
        <Text style={[textStyle("title3"), { color: late ? colors.danger : colors.ink }]}>
          {waitLabel(minutes)}
        </Text>
      </View>

      <View style={{ gap: spacing[2] }}>
        {items.map((item) => (
          <DishRow
            key={item.id}
            item={item}
            onTick={
              column === "new" || item.cancelled || item.served
                ? undefined
                : () =>
                    changeOrder({
                      action: "tick",
                      orderId: order.id,
                      itemIds: [item.id],
                      done: !item.done,
                    })
            }
          />
        ))}
      </View>

      {elsewhere > 0 ? (
        <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
          + {elsewhere} {elsewhere === 1 ? "dish" : "dishes"} in another kitchen
        </Text>
      ) : null}

      {cancelled ? (
        <Text style={[textStyle("callout"), { color: colors.danger, fontWeight: "600" }]}>
          Cancelled at the till. Don&apos;t make it.
        </Text>
      ) : column === "new" ? (
        <BigButton
          label="Start preparing"
          onPress={() => changeOrder({ action: "start", orderId: order.id, itemIds })}
        />
      ) : column === "preparing" ? (
        <BigButton
          label="Mark ready"
          variant="success"
          onPress={() => changeOrder({ action: "ready", orderId: order.id, itemIds })}
        />
      ) : (
        <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
          Waiting to be served. Leaves this screen when the till marks it served.
        </Text>
      )}
    </View>
  );
}

function DishRow({ item, onTick }: { item: KitchenItem; onTick: (() => void) | undefined }) {
  const { colors, spacing, radius } = useTheme();
  const muted = item.cancelled || item.done;
  const ink = muted ? colors.inkMuted : colors.ink;
  const content = (
    <>
      <Text style={[textStyle("title3"), { color: ink, minWidth: 40 }]}>
        {item.quantity} &times;
      </Text>
      <View style={{ flex: 1 }}>
        <Text style={[textStyle("title3"), { color: ink }]}>{item.name}</Text>
        {item.note ? (
          <Text
            style={[
              textStyle("body"),
              { color: muted ? colors.inkMuted : colors.danger, fontWeight: "600" },
            ]}
          >
            {item.note}
          </Text>
        ) : null}
        {item.cancelled ? (
          <Text style={[textStyle("body"), { color: colors.danger, fontWeight: "700" }]}>
            Cancelled
          </Text>
        ) : item.served ? (
          <Text style={[textStyle("body"), { color: colors.inkMuted, fontWeight: "600" }]}>
            ✓ Served
          </Text>
        ) : null}
      </View>
    </>
  );
  const row = { flexDirection: "row", alignItems: "center", gap: spacing[3] } as const;
  if (!onTick) return <View style={{ ...row, minHeight: 32 }}>{content}</View>;

  return (
    // The whole row is the target: easier to hit with wet or gloved hands than the circle alone.
    <Pressable
      onPress={onTick}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: item.done }}
      accessibilityLabel={item.name}
      style={({ pressed }) => ({
        ...row,
        minHeight: 64,
        paddingHorizontal: spacing[3],
        paddingVertical: spacing[2],
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: item.done ? colors.border : colors.surfaceSunken,
        backgroundColor: item.done ? colors.surfaceRaised : colors.surfaceSunken,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {content}
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: radius.full,
          borderWidth: 2,
          borderColor: item.done ? colors.success : colors.inkFaint,
          backgroundColor: item.done ? colors.success : colors.surfaceRaised,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {item.done ? (
          <Text style={[textStyle("headline"), { color: colors.onAccent, fontWeight: "700" }]}>
            ✓
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
