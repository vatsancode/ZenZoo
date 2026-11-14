import { useTheme } from "@zenzoo/design-tokens";
import { Input, textStyle } from "@zenzoo/ui-native";
import { Pressable, Text, View } from "react-native";
import { formatRupees } from "../billing/money";
import { CASH, ON_ACCOUNT } from "./paymentOptions";
import { typedPaise, type Payment } from "./usePayment";

const NOTES_PAISE = [10000, 20000, 50000, 200000];

interface PaymentLineCardProps {
  index: number;
  payment: Payment;
  customerName: string;
}

const decimal = /^\d*\.?\d*$/;

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        minHeight: 48,
        paddingHorizontal: spacing[5],
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: selected ? colors.accent : colors.surfaceCanvas,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text
        style={[
          textStyle("body"),
          { color: selected ? colors.onAccent : colors.ink, fontWeight: "600" },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * One payment: its method, (when split) its amount, and for cash the change. The account the money
 * lands in is mapped to the method in Settings, so it is not asked here.
 */
export default function PaymentLineCard({ index, payment, customerName }: PaymentLineCardProps) {
  const { colors, spacing, radius } = useTheme();
  const line = payment.pay[index]!;
  const amount = payment.amounts[index] ?? 0;
  const split = payment.pay.length > 1;
  const isCash = line.method === CASH;
  const given = typedPaise(line.tendered);

  return (
    <View
      style={{
        gap: spacing[3],
        padding: spacing[3],
        borderRadius: radius.md,
        backgroundColor: colors.surfaceSunken,
      }}
    >
      {split ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[3] }}>
          <Text style={[textStyle("callout"), { color: colors.inkMuted, flex: 1 }]}>
            Payment {index + 1}
          </Text>
          <Pressable
            onPress={() => payment.removeLine(index)}
            accessibilityRole="button"
            accessibilityLabel={`Remove payment ${index + 1}`}
            hitSlop={10}
          >
            <Text style={[textStyle("callout"), { color: colors.danger, fontWeight: "600" }]}>
              Remove
            </Text>
          </Pressable>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing[2] }}>
        {payment.methodChips.map((method) => (
          <Chip
            key={method.code}
            label={method.name}
            selected={line.method === method.code}
            onPress={() => payment.chooseMethod(index, method.code)}
          />
        ))}
      </View>

      {line.method === "" && !payment.customer ? (
        <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
          To pay later, choose a customer first.
        </Text>
      ) : null}

      {/* A split payment: every method, UPI and card included, gets its own amount to adjust. */}
      {split ? (
        <View style={{ gap: spacing[2] }}>
          {/* For cash this one box is both: the amount counted towards the bill and the cash taken. */}
          <Text style={[textStyle("caption"), { color: colors.inkMuted }]}>
            {isCash ? "CASH RECEIVED" : "AMOUNT"}
          </Text>
          <Input
            autoFocus={isCash}
            keyboardType="decimal-pad"
            placeholder="0"
            accessibilityLabel={`Amount for payment ${index + 1}`}
            // Tapping the box selects what is in it, so typing replaces the amount.
            selectTextOnFocus
            value={line.amount === "" ? String(amount ? amount / 100 : "") : line.amount}
            onChangeText={(text) => {
              if (decimal.test(text)) payment.setLineAmount(index, text);
            }}
            style={{
              height: 64,
              fontSize: 26,
              textAlign: "right",
              borderRadius: radius.md,
              backgroundColor: colors.surfaceCanvas,
            }}
          />
        </View>
      ) : null}

      {line.method === ON_ACCOUNT ? (
        <Text style={[textStyle("callout"), { color: colors.warning }]}>
          {formatRupees(amount)} goes on {customerName}&apos;s account, to collect later.
        </Text>
      ) : null}

      {isCash && !split ? (
        <View style={{ gap: spacing[2] }}>
          <Text style={[textStyle("caption"), { color: colors.inkMuted }]}>CASH RECEIVED</Text>
          <Input
            // Picking Cash puts the cursor here; on a phone or tablet with no keyboard
            // attached the on-screen keypad opens by itself.
            autoFocus
            keyboardType="decimal-pad"
            placeholder={String(amount / 100)}
            value={line.tendered}
            onChangeText={(text) => {
              if (decimal.test(text)) payment.updateLine(index, { tendered: text });
            }}
            invalid={given !== null && given < amount}
            style={{
              height: 64,
              fontSize: 26,
              textAlign: "right",
              borderRadius: radius.md,
              backgroundColor: colors.surfaceCanvas,
            }}
          />

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing[2] }}>
            <Chip
              label="Exact"
              selected={line.tendered === ""}
              onPress={() => payment.updateLine(index, { tendered: "" })}
            />
            {NOTES_PAISE.filter((note) => note >= amount).map((note) => (
              <Chip
                key={note}
                label={formatRupees(note)}
                selected={given === note}
                onPress={() => payment.updateLine(index, { tendered: String(note / 100) })}
              />
            ))}
          </View>

          {given !== null && given < amount ? (
            <BalanceRow
              label="Balance to be paid"
              value={formatRupees(amount - given)}
              color={colors.danger}
            />
          ) : given !== null && given > amount ? (
            <BalanceRow
              label="Change to give back"
              value={formatRupees(given - amount)}
              color={colors.success}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function BalanceRow({ label, value, color }: { label: string; value: string; color: string }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "baseline",
        paddingVertical: spacing[2],
        paddingHorizontal: spacing[4],
        borderRadius: radius.md,
        backgroundColor: colors.surfaceCanvas,
      }}
    >
      <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>{label}</Text>
      <Text style={[textStyle("title2"), { color }]}>{value}</Text>
    </View>
  );
}
