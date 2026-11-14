import { useTheme } from "@zenzoo/design-tokens";
import { Button, textStyle } from "@zenzoo/ui-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Chips from "../../components/Chips";
import SidePanel from "../../components/SidePanel";
import { formatRupees } from "../billing/money";
import { MOCK_PAYMENT_OPTIONS } from "../payment/paymentOptions";
import {
  RETURN_REASONS,
  returnableOf,
  returnValueOf,
  type RefundMode,
  type Sale,
} from "./salesData";
import type { ReturnDraft } from "./salesStore";

interface ReturnPanelProps {
  open: boolean;
  sale: Sale;
  onClose: () => void;
  onConfirm: (draft: ReturnDraft) => void;
}

const MODE_OPTIONS: { value: RefundMode; label: string }[] = [
  { value: "money", label: "Pay back" },
  { value: "credit", label: "Store credit" },
  { value: "none", label: "No refund" },
];

/** Take items back from one sale: how many of each, why, and how the customer is made whole. */
export default function ReturnPanel({ open, sale, onClose, onConfirm }: ReturnPanelProps) {
  const { colors, spacing, radius } = useTheme();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [reason, setReason] = useState<string>(RETURN_REASONS[0]);
  const [mode, setMode] = useState<RefundMode>("money");
  const [method, setMethod] = useState(MOCK_PAYMENT_OPTIONS.methods[0]?.code ?? "");
  const [accountId, setAccountId] = useState(MOCK_PAYMENT_OPTIONS.accounts[0]?.id ?? "");

  // Each time the panel opens, start clean.
  useEffect(() => {
    if (!open) return;
    setQuantities({});
    setReason(RETURN_REASONS[0]);
    setMode("money");
  }, [open]);

  const returnable = sale.lines.filter((line) => returnableOf(line) > 0);
  const value = useMemo(
    () =>
      sale.lines.reduce(
        (sum, line) => sum + returnValueOf(sale, line, quantities[line.id] ?? 0),
        0,
      ),
    [sale, quantities],
  );
  const picked = Object.values(quantities).reduce((sum, quantity) => sum + quantity, 0);
  const canCredit = sale.customerId !== undefined;
  const effectiveMode = mode === "credit" && !canCredit ? "money" : mode;

  function step(lineId: string, max: number, delta: number) {
    setQuantities((current) => ({
      ...current,
      [lineId]: Math.min(Math.max((current[lineId] ?? 0) + delta, 0), max),
    }));
  }

  function confirm() {
    onConfirm({
      reason,
      quantities,
      value,
      refund:
        effectiveMode === "money"
          ? { mode: "money", amount: value, method, accountId }
          : effectiveMode === "credit"
            ? { mode: "credit", amount: value }
            : { mode: "none", amount: 0 },
    });
  }

  const heading = (text: string) => (
    <Text style={[textStyle("headline"), { color: colors.ink }]}>{text}</Text>
  );

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      title={`Return items · ${sale.number}`}
      width={520}
      footer={
        <View style={{ flexDirection: "row", gap: spacing[3] }}>
          <View style={{ flex: 1 }}>
            <Button label="Cancel" variant="secondary" onPress={onClose} />
          </View>
          <View style={{ flex: 2 }}>
            <Button label="Record return" disabled={picked === 0} onPress={confirm} />
          </View>
        </View>
      }
    >
      <View style={{ gap: spacing[8] }}>
        <View style={{ gap: spacing[3] }}>
          {heading("What is coming back")}
          {returnable.map((line) => {
            const max = returnableOf(line);
            const quantity = quantities[line.id] ?? 0;
            return (
              <View
                key={line.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing[3],
                  padding: spacing[4],
                  borderRadius: radius.md,
                  backgroundColor: colors.surfaceSunken,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[textStyle("body"), { color: colors.ink }]}>{line.name}</Text>
                  <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
                    {max} of {line.quantity} can come back
                  </Text>
                </View>
                <Stepper
                  value={quantity}
                  label={line.name}
                  canDecrease={quantity > 0}
                  canIncrease={quantity < max}
                  onDecrease={() => step(line.id, max, -1)}
                  onIncrease={() => step(line.id, max, 1)}
                />
              </View>
            );
          })}
        </View>

        <View style={{ gap: spacing[4] }}>
          {heading("Why")}
          <Chips
            accessibilityLabel="Reason for the return"
            options={RETURN_REASONS.map((item) => ({ value: item, label: item }))}
            value={[reason]}
            onChange={(next) => setReason(next[0] ?? reason)}
          />
        </View>

        <View style={{ gap: spacing[4] }}>
          {heading("Refund")}
          <Chips
            accessibilityLabel="How the customer is made whole"
            options={MODE_OPTIONS.filter((option) => option.value !== "credit" || canCredit)}
            value={[effectiveMode]}
            onChange={(next) => setMode((next[0] as RefundMode | undefined) ?? mode)}
          />
          {!canCredit ? (
            <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
              Store credit needs a known customer.
            </Text>
          ) : null}

          {effectiveMode === "money" ? (
            <View style={{ gap: spacing[4] }}>
              <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>Paid back by</Text>
              <Chips
                accessibilityLabel="Refund method"
                options={MOCK_PAYMENT_OPTIONS.methods.map((item) => ({
                  value: item.code,
                  label: item.name,
                }))}
                value={[method]}
                onChange={(next) => setMethod(next[0] ?? method)}
              />
              <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>Taken out of</Text>
              <Chips
                accessibilityLabel="Refund account"
                options={MOCK_PAYMENT_OPTIONS.accounts.map((item) => ({
                  value: item.id,
                  label: item.name,
                }))}
                value={[accountId]}
                onChange={(next) => setAccountId(next[0] ?? accountId)}
              />
            </View>
          ) : null}
        </View>

        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            padding: spacing[4],
            borderRadius: radius.md,
            backgroundColor: colors.surfaceSunken,
          }}
        >
          <Text style={[textStyle("bodyMedium"), { color: colors.ink }]}>
            {effectiveMode === "money"
              ? "To pay back"
              : effectiveMode === "credit"
                ? "To add as store credit"
                : "Value of the items"}
          </Text>
          <Text style={[textStyle("title3"), { color: colors.ink }]}>{formatRupees(value)}</Text>
        </View>
      </View>
    </SidePanel>
  );
}

function Stepper({
  value,
  label,
  canDecrease,
  canIncrease,
  onDecrease,
  onIncrease,
}: {
  value: number;
  label: string;
  canDecrease: boolean;
  canIncrease: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  const { colors, spacing, radius } = useTheme();
  const button = (glyph: string, description: string, enabled: boolean, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityLabel={`${description} ${label}`}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surfaceRaised,
        opacity: !enabled ? 0.35 : pressed ? 0.7 : 1,
      })}
    >
      <Text style={[textStyle("title3"), { color: colors.ink }]}>{glyph}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[2] }}>
      {button("−", "Fewer", canDecrease, onDecrease)}
      <Text style={[textStyle("data"), { minWidth: 28, textAlign: "center", color: colors.ink }]}>
        {value}
      </Text>
      {button("+", "More", canIncrease, onIncrease)}
    </View>
  );
}
