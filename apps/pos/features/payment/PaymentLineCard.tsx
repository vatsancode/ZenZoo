import { useTheme } from "@zenzoo/design-tokens";
import { Input, textStyle } from "@zenzoo/ui-native";
import { Pressable, Text, View } from "react-native";
import { useScreen } from "../../components/useScreen";
import { formatRupees } from "../billing/money";
import { MONEY_TEXT, typedPaise } from "./payLines";
import type { Payment } from "./usePayment";

const NOTES_PAISE = [10000, 20000, 50000, 200000];

interface PaymentLineCardProps {
  index: number;
  payment: Payment;
}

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
  const { phone, short } = useScreen();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        minHeight: 48,
        paddingHorizontal: phone || short ? spacing[4] : spacing[5],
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
export default function PaymentLineCard({ index, payment }: PaymentLineCardProps) {
  const { colors, spacing, radius } = useTheme();
  const { short } = useScreen();
  const line = payment.pay[index]!;
  const amount = payment.amounts[index] ?? 0;
  const split = payment.pay.length > 1;
  const isCash = payment.isCash(line.method);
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
            key={method.id}
            label={method.name}
            selected={line.method === method.id}
            onPress={() => payment.chooseMethod(index, method.id)}
          />
        ))}
      </View>

      {/* A split payment: every method, UPI and card included, gets its own amount to adjust. */}
      {split ? (
        <View style={{ gap: spacing[2] }}>
          <Text style={[textStyle("caption"), { color: colors.inkMuted }]}>AMOUNT</Text>
          <Input
            keyboardType="decimal-pad"
            placeholder="0"
            accessibilityLabel={`Amount for payment ${index + 1}`}
            // Tapping the box selects what is in it, so typing replaces the amount.
            selectTextOnFocus
            value={line.amount === "" ? String(amount ? amount / 100 : "") : line.amount}
            onChangeText={(text) => {
              if (MONEY_TEXT.test(text)) payment.setLineAmount(index, text);
            }}
            style={{
              height: short ? 52 : 64,
              fontSize: 26,
              textAlign: "right",
              borderRadius: radius.md,
              backgroundColor: colors.surfaceCanvas,
            }}
          />
        </View>
      ) : null}

      {isCash ? (
        <View style={{ gap: spacing[2] }}>
          <Text style={[textStyle("caption"), { color: colors.inkMuted }]}>CASH RECEIVED</Text>
          <Input
            // Picking Cash puts the cursor here; on a phone or tablet with no keyboard
            // attached the on-screen keypad opens by itself. In a split the amount comes first.
            autoFocus={!split}
            accessibilityLabel={`Cash received for payment ${index + 1}`}
            keyboardType="decimal-pad"
            placeholder={String(amount / 100)}
            value={line.tendered}
            onChangeText={(text) => {
              if (MONEY_TEXT.test(text)) payment.updateLine(index, { tendered: text });
            }}
            invalid={given !== null && given < amount}
            style={{
              height: short ? 52 : 64,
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
