import { useTheme } from "@zenzoo/design-tokens";
import { Input, textStyle } from "@zenzoo/ui-native";
import { Children, useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import BigButton from "../../components/BigButton";
import TrashIcon from "../../components/TrashIcon";
import { useScreen } from "../../components/useScreen";
import { MAX_BILL_NAME, type DiscountKind } from "./bill";
import { markItemServed, markServed } from "../../services/kitchen/kitchenStore";
import OrderTicket from "../kitchen/OrderTicket";
import { openOrdersOf } from "../kitchen/kitchenView";
import type { LineIssue } from "./lineCheck";
import { formatRupees } from "./money";
import type { Bill } from "./usePosBills";
import { nameTakenBy } from "../table-bills/tableBill";
import { useTableBills } from "../table-bills/useTableBills";
import { billLabel } from "./bill";

/** Whole numbers only, up to 9 digits - rupees or percent is chosen with the toggle. */
const DISCOUNT_TEXT = /^\d{0,9}$/;

interface CartPanelProps {
  bill: Bill;
  /** Pays the bill, or on a table tablet sends it to the counter. */
  onCharge: () => void;
  /** The bill is on its way to the counter: nothing on it may change any more. */
  busy?: boolean;
  /** Gives a table's bill back to its table. */
  onSendBack: () => void;
}

export default function CartPanel({ bill, onCharge, busy, onSendBack }: CartPanelProps) {
  const { colors, spacing, radius } = useTheme();
  // On a sideways phone only the total and Charge stay pinned; the discount scrolls with the items.
  const { short, phone } = useScreen();
  const [noteOpenId, setNoteOpenId] = useState<string | null>(null);
  const [namingId, setNamingId] = useState<string | null>(null);
  const [confirmingVoid, setConfirmingVoid] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  // The bill being charged with something on it the kitchen was never sent.
  const [chargingId, setChargingId] = useState<string | null>(null);

  const tables = useTableBills();
  const atTable = tables.table;
  const fromTable = bill.active.table;
  const usedBy = atTable
    ? nameTakenBy(
        bill.active.name,
        bill.active.id,
        [
          ...bill.bills.map((open) => ({ id: open.id, label: billLabel(open) })),
          ...tables.sent.map((sent) => ({
            id: sent.id,
            label: billLabel(JSON.parse(sent.payload)),
          })),
        ],
        tables.names,
      )
    : null;
  // The counter's list would show several tablets' "Bill 3".
  const nameless = atTable && !bill.active.name.trim();

  const { kitchen, unsent } = bill;
  const orders = kitchen.orders.filter((order) => order.billId === bill.active.id);
  const cooking = openOrdersOf(orders, bill.active.id).length > 0;
  const canSend = kitchen.enabled && unsent.length > 0;
  const unsentBlocked = unsent.some((l) => bill.lineIssues.get(l.id)?.kind === "unavailable");
  const askBeforeCharge = canSend && chargingId === bill.active.id;
  const grossOf = new Map(
    bill.lines.map((line, index) => [line.id, bill.priced.lines[index]?.gross ?? 0]),
  );

  function charge() {
    if (nameless) {
      setNamingId(bill.active.id);
      return;
    }
    if (canSend) setChargingId(bill.active.id);
    else onCharge();
  }
  const empty = bill.lines.length === 0;
  const kitchenHasIt = orders.some((order) => order.items.some((item) => !item.cancelled));
  // A blank counter bill has nothing to void. A QR bill can always be rejected. What the kitchen has
  // can only be cancelled at the counter.
  const canVoid = !bill.blank && !(atTable && kitchenHasIt);
  const naming = namingId === bill.active.id;

  // The undo bar goes away on its own after a few seconds.
  const removedLine = bill.removedLine;
  useEffect(() => {
    if (!removedLine) return;
    const timer = setTimeout(bill.dismissRemoved, 6000);
    return () => clearTimeout(timer);
  }, [removedLine]);

  function closeVoid() {
    setConfirmingVoid(false);
    setVoidReason("");
  }

  function confirmVoid() {
    void bill.voidBill(bill.active.id, voidReason);
    closeVoid();
  }

  return (
    <View
      pointerEvents={busy ? "none" : "auto"}
      style={{ flex: 1, backgroundColor: colors.surfaceRaised }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[4],
          paddingHorizontal: spacing[4],
          paddingVertical: short ? spacing[2] : spacing[4],
        }}
      >
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing[3] }}>
          <Text
            numberOfLines={1}
            style={[textStyle("title3"), { color: colors.ink, flexShrink: 1 }]}
          >
            {bill.label}
          </Text>
          <Pressable
            onPress={() => setNamingId(naming ? null : bill.active.id)}
            accessibilityRole="button"
            hitSlop={12}
          >
            <Text style={[textStyle("callout"), { color: colors.accent, fontWeight: "600" }]}>
              {naming ? "Done" : bill.active.name ? "Rename" : "Add name"}
            </Text>
          </Pressable>
        </View>
        {canVoid && !confirmingVoid ? (
          <Pressable
            onPress={() => setConfirmingVoid(true)}
            accessibilityRole="button"
            hitSlop={12}
          >
            <Text style={[textStyle("callout"), { color: colors.danger, fontWeight: "600" }]}>
              Void bill
            </Text>
          </Pressable>
        ) : null}
      </View>

      {fromTable ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: spacing[3],
            paddingHorizontal: spacing[4],
            paddingBottom: short ? spacing[2] : spacing[3],
          }}
        >
          <Text
            numberOfLines={1}
            style={[textStyle("callout"), { color: colors.inkMuted, flexShrink: 1 }]}
          >
            From {fromTable.tablet}
          </Text>
          <Pressable onPress={onSendBack} accessibilityRole="button" hitSlop={12}>
            <Text style={[textStyle("callout"), { color: colors.accent, fontWeight: "600" }]}>
              Send back to table
            </Text>
          </Pressable>
        </View>
      ) : null}

      {naming ? (
        <View
          style={{
            gap: spacing[2],
            paddingHorizontal: spacing[4],
            paddingBottom: short ? spacing[2] : spacing[3],
          }}
        >
          <Input
            autoFocus
            placeholder="e.g. Table 4"
            value={bill.active.name}
            maxLength={MAX_BILL_NAME}
            onChangeText={bill.setName}
            onSubmitEditing={() => setNamingId(null)}
            style={{ height: 52 }}
          />
          {nameless ? (
            <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
              Which table is this for? The counter needs to know.
            </Text>
          ) : null}
        </View>
      ) : null}

      {usedBy ? (
        <Text
          accessibilityRole="alert"
          style={[
            textStyle("callout"),
            {
              color: colors.warning,
              fontWeight: "600",
              paddingHorizontal: spacing[4],
              paddingBottom: short ? spacing[2] : spacing[3],
            },
          ]}
        >
          {bill.active.name.trim()} already has an open bill on {usedBy}.
        </Text>
      ) : null}

      {confirmingVoid ? (
        <View
          style={{
            gap: short ? spacing[2] : spacing[3],
            marginHorizontal: spacing[4],
            marginBottom: short ? spacing[2] : spacing[3],
            padding: short ? spacing[3] : spacing[4],
            borderRadius: radius.lg,
            borderWidth: 2,
            borderColor: colors.danger,
            backgroundColor: colors.surfaceSunken,
          }}
        >
          <Text style={[textStyle("callout"), { color: colors.ink, fontWeight: "600" }]}>
            {bill.active.source === "qr"
              ? "Void this bill? The customer's QR order is rejected."
              : cooking
                ? "Void this bill? Its items are thrown away and the kitchen is told."
                : "Void this bill? Its items are thrown away."}
          </Text>
          <Input
            placeholder="Reason (optional)"
            value={voidReason}
            onChangeText={setVoidReason}
            style={{ height: short ? 44 : 52 }}
          />
          <View style={{ flexDirection: "row", gap: spacing[3] }}>
            <View style={{ flex: 1 }}>
              <BigButton label="Keep" variant="secondary" onPress={closeVoid} />
            </View>
            <View style={{ flex: 1 }}>
              <Pressable
                onPress={confirmVoid}
                accessibilityRole="button"
                style={({ pressed }) => ({
                  height: short ? 52 : 72,
                  borderRadius: radius.full,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: colors.danger,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <Text style={[textStyle("title3"), { color: colors.onAccent }]}>Void</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {removedLine ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginHorizontal: spacing[4],
            marginBottom: spacing[3],
            paddingVertical: spacing[2],
            paddingLeft: spacing[4],
            paddingRight: spacing[2],
            borderRadius: radius.md,
            backgroundColor: colors.ink,
          }}
        >
          <Text style={[textStyle("callout"), { color: colors.surfaceCanvas, flex: 1 }]}>
            Removed {removedLine.name}
          </Text>
          <Pressable
            onPress={bill.undoRemove}
            accessibilityRole="button"
            style={{ minHeight: 44, paddingHorizontal: spacing[4], justifyContent: "center" }}
          >
            <Text style={[textStyle("callout"), { color: colors.accent, fontWeight: "700" }]}>
              Undo
            </Text>
          </Pressable>
        </View>
      ) : null}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: spacing[4], gap: spacing[3] }}
      >
        {canSend && orders.length > 0 ? (
          <Text style={[textStyle("caption"), { color: colors.accent, fontWeight: "700" }]}>
            Not sent yet
          </Text>
        ) : null}
        {empty ? (
          <Text style={[textStyle("body"), { color: colors.inkMuted, paddingVertical: spacing[8] }]}>
            Tap an item to add it to the bill.
          </Text>
        ) : (
          unsent.map((line) => (
            <View
              key={line.id}
              style={{
                gap: spacing[3],
                padding: short ? spacing[3] : spacing[4],
                borderRadius: radius.md,
                backgroundColor: colors.surfaceSunken,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[3] }}>
                <View style={{ flex: 1 }}>
                  <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "700" }]}>
                    {line.name}
                  </Text>
                  <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
                    {formatRupees(line.unitPrice)} each
                  </Text>
                </View>
                <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "700" }]}>
                  {formatRupees(grossOf.get(line.id) ?? 0)}
                </Text>
                <DeleteButton name={line.name} onPress={() => bill.removeLine(line.id)} />
              </View>

              <LineHint
                issue={bill.lineIssues.get(line.id)}
                onAccept={() => bill.acceptPrice(line.id)}
              />

              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[2] }}>
                <StepButton
                  label={"−"}
                  description="Decrease quantity"
                  disabled={line.quantity <= 1}
                  onPress={() => bill.changeQuantity(line.id, -1)}
                />
                <Text
                  selectable={false}
                  style={[
                    textStyle("title2"),
                    { color: colors.ink, minWidth: 48, textAlign: "center" },
                  ]}
                >
                  {line.quantity}
                </Text>
                <StepButton
                  label="+"
                  description="Increase quantity"
                  disabled={bill.lineIssues.get(line.id)?.kind === "unavailable"}
                  onPress={() => bill.changeQuantity(line.id, 1)}
                />
                <View style={{ flex: 1 }} />
                <Pressable
                  onPress={() => setNoteOpenId(noteOpenId === line.id ? null : line.id)}
                  accessibilityRole="button"
                  hitSlop={10}
                  style={{ paddingVertical: spacing[2] }}
                >
                  <Text style={[textStyle("callout"), { color: colors.accent, fontWeight: "600" }]}>
                    {line.note ? "Edit note" : "Add note"}
                  </Text>
                </Pressable>
              </View>

              {noteOpenId === line.id ? (
                <Input
                  placeholder="e.g. no sugar, extra hot"
                  value={line.note}
                  onChangeText={(text) => bill.setNote(line.id, text)}
                  style={{ height: 52 }}
                />
              ) : line.note ? (
                <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
                  Note: {line.note}
                </Text>
              ) : null}
            </View>
          ))
        )}
        {/* What the kitchen has, newest order first. */}
        {[...orders].reverse().map((order) => (
          <OrderTicket
            key={order.id}
            order={order}
            stuck={kitchen.stuck}
            onServed={() => void markServed(order.id)}
            onItemServed={(id) => void markItemServed(order.id, id)}
            priceOf={(id) => grossOf.get(id)}
            onCancel={atTable ? undefined : (id) => void bill.cancelSentLine(order.id, id)}
            hintFor={(id) => (
              <LineHint issue={bill.lineIssues.get(id)} onAccept={() => bill.acceptPrice(id)} />
            )}
          />
        ))}
        {atTable && kitchenHasIt ? (
          <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
            Only the counter can cancel dishes the kitchen has.
          </Text>
        ) : null}
        {short && !atTable ? <DiscountRow bill={bill} /> : null}
      </ScrollView>

      <View
        style={{
          paddingHorizontal: spacing[4],
          paddingVertical: short ? spacing[2] : spacing[4],
          gap: short ? spacing[2] : spacing[3],
        }}
      >
        {short || atTable ? null : <DiscountRow bill={bill} />}

        <View style={{ gap: spacing[1] }}>
          {/* With no discount the subtotal repeats "To pay", so a short screen leaves it out. */}
          {short && bill.priced.lineDiscounts + bill.priced.billDiscount === 0 ? null : (
            <TotalRow label="Subtotal" value={formatRupees(bill.priced.subtotal)} />
          )}
          {bill.priced.lineDiscounts + bill.priced.billDiscount > 0 ? (
            <TotalRow
              label="Discount"
              value={`-${formatRupees(bill.priced.lineDiscounts + bill.priced.billDiscount)}`}
            />
          ) : null}
          <TotalRow label="To pay" value={formatRupees(bill.toPay)} strong />
        </View>

        {askBeforeCharge ? (
          <View style={{ gap: short ? spacing[2] : spacing[3] }}>
            <Text style={[textStyle("callout"), { color: colors.ink, fontWeight: "600" }]}>
              {unsent.length === 1
                ? `${unsent[0]!.name} was not sent to the kitchen.`
                : `${unsent.length} items were not sent to the kitchen.`}
            </Text>
            <Buttons stacked={phone}>
              <BigButton
                label={atTable ? "Only to counter" : "Only charge"}
                variant="secondary"
                onPress={() => {
                  setChargingId(null);
                  onCharge();
                }}
              />
              <BigButton
                label={atTable ? "Send to both" : "Send and charge"}
                disabled={bill.needsReview}
                onPress={() => {
                  setChargingId(null);
                  // In this order: a table's bill must follow its dishes, not overtake them.
                  void bill.sendUnsent().then(onCharge);
                }}
              />
            </Buttons>
          </View>
        ) : (
          <Buttons stacked={phone}>
            <BigButton
              label={
                bill.needsReview
                  ? "Check marked items"
                  : atTable
                    ? canSend
                      ? "To counter"
                      : "Send to counter"
                    : empty
                      ? "Charge"
                      : `Charge ${formatRupees(bill.toPay)}`
              }
              variant={canSend ? "secondary" : "primary"}
              disabled={empty || bill.needsReview}
              loading={busy}
              onPress={charge}
            />
            {canSend ? (
              <BigButton
                label={short ? "Send" : "Send to kitchen"}
                disabled={unsentBlocked}
                onPress={() => void bill.sendUnsent()}
              />
            ) : null}
          </Buttons>
        )}
      </View>
    </View>
  );
}

/** One or two buttons beside each other, or below each other on an upright phone. */
function Buttons({ stacked, children }: { stacked: boolean; children: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: stacked ? "column" : "row", gap: spacing[3] }}>
      {Children.toArray(children).map((child, index) => (
        <View key={index} style={stacked ? null : { flex: 1 }}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** A short note under a bill line that no longer matches the catalogue. */
function LineHint({ issue, onAccept }: { issue: LineIssue | undefined; onAccept: () => void }) {
  const { colors, spacing } = useTheme();
  if (!issue) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[3] }}>
      <Text style={[textStyle("callout"), { color: colors.danger, fontWeight: "600", flex: 1 }]}>
        {issue.kind === "price"
          ? `Price changed to ${formatRupees(issue.price)}`
          : "No longer available. Remove it."}
      </Text>
      {issue.kind === "price" ? (
        <Pressable
          onPress={onAccept}
          accessibilityRole="button"
          hitSlop={10}
          style={{ paddingVertical: spacing[2] }}
        >
          <Text style={[textStyle("callout"), { color: colors.accent, fontWeight: "700" }]}>
            Update price
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function StepButton({
  label,
  description,
  disabled,
  onPress,
}: {
  label: string;
  description: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors, radius } = useTheme();
  const { short } = useScreen();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={description}
      style={({ pressed }) => ({
        width: short ? 44 : 56,
        height: short ? 44 : 56,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? colors.accent : colors.surfaceCanvas,
        opacity: disabled ? 0.35 : 1,
      })}
    >
      <Text selectable={false} style={[textStyle("title1"), { color: colors.ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function DeleteButton({ name, onPress }: { name: string; onPress: () => void }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Remove ${name}`}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        // Quiet at rest so it isn't hit by accident; turns red only while pressed.
        backgroundColor: pressed ? colors.danger : "transparent",
      })}
    >
      {({ pressed }) => <TrashIcon color={pressed ? colors.onAccent : colors.inkFaint} />}
    </Pressable>
  );
}

function DiscountRow({ bill }: { bill: Bill }) {
  const { colors, spacing, radius } = useTheme();
  const kinds: { kind: DiscountKind; label: string }[] = [
    { kind: "percent", label: "%" },
    { kind: "amount", label: "₹" },
  ];

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[2] }}>
      <Input
        keyboardType="number-pad"
        placeholder="Bill discount"
        value={bill.discountText}
        onChangeText={(text) => {
          // Anything else is ignored whole, so a pasted "12.5" can't turn into 125.
          if (DISCOUNT_TEXT.test(text)) bill.setDiscountText(text);
        }}
        style={{ flex: 1, minWidth: 0, height: 52 }}
      />
      {kinds.map(({ kind, label }) => {
        const active = bill.discountKind === kind;
        return (
          <Pressable
            key={kind}
            onPress={() => bill.setDiscountKind(kind)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={{
              width: 52,
              height: 52,
              borderRadius: radius.md,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: active ? colors.accent : colors.surfaceSunken,
            }}
          >
            <Text
              style={[
                textStyle("title3"),
                { color: active ? colors.onAccent : colors.ink },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const { colors } = useTheme();
  const style = strong ? textStyle("title3") : textStyle("callout");
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <Text style={[style, { color: strong ? colors.ink : colors.inkMuted }]}>{label}</Text>
      <Text style={[style, { color: colors.ink, fontWeight: strong ? "700" : "500" }]}>{value}</Text>
    </View>
  );
}
