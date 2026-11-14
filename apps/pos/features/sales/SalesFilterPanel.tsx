import { useTheme } from "@zenzoo/design-tokens";
import { Button, textStyle } from "@zenzoo/ui-native";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Chips from "../../components/Chips";
import DatePicker from "../../components/DatePicker";
import SidePanel from "../../components/SidePanel";
import { MOCK_PAYMENT_OPTIONS, ON_ACCOUNT } from "../payment/paymentOptions";
import { datePresets, STORE_CREDIT } from "./salesData";

export interface SalesFilters {
  /** Payment method codes to show; empty means every method. */
  methods: string[];
  /** Accounts the money was received into; empty means every account. */
  accounts: string[];
  /** ISO dates, YYYY-MM-DD, or "" for no limit on that side. */
  from: string;
  to: string;
}

export const NO_FILTERS: SalesFilters = { methods: [], accounts: [], from: "", to: "" };

const METHOD_OPTIONS = [
  ...MOCK_PAYMENT_OPTIONS.methods.map((method) => ({ value: method.code, label: method.name })),
  { value: STORE_CREDIT, label: "Store credit" },
  { value: ON_ACCOUNT, label: "On account" },
];

const ACCOUNT_OPTIONS = MOCK_PAYMENT_OPTIONS.accounts.map((account) => ({
  value: account.id,
  label: account.name,
}));

interface SalesFilterPanelProps {
  open: boolean;
  filters: SalesFilters;
  onClose: () => void;
  onApply: (filters: SalesFilters) => void;
}

/** The sales filters in a side panel: the timeline, the payment method and the account. */
export default function SalesFilterPanel({ open, filters, onClose, onApply }: SalesFilterPanelProps) {
  const { colors, spacing } = useTheme();
  const [draft, setDraft] = useState<SalesFilters>(filters);

  // Each time the panel opens, start from what is currently applied.
  useEffect(() => {
    if (open) setDraft(filters);
  }, [open, filters]);

  const presets = datePresets();
  const activePreset = presets.find((preset) => preset.from === draft.from && preset.to === draft.to);
  const backwards = draft.from !== "" && draft.to !== "" && draft.from > draft.to;

  const heading = (text: string) => (
    <Text style={[textStyle("headline"), { color: colors.ink }]}>{text}</Text>
  );
  const hint = (text: string) => (
    <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>{text}</Text>
  );

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      title="Filters"
      width={480}
      footer={
        <View style={{ flexDirection: "row", gap: spacing[3] }}>
          <View style={{ flex: 1 }}>
            <Button label="Reset" variant="secondary" onPress={() => setDraft(NO_FILTERS)} />
          </View>
          <View style={{ flex: 2 }}>
            <Button label="Apply filters" disabled={backwards} onPress={() => onApply(draft)} />
          </View>
        </View>
      }
    >
      <View style={{ gap: spacing[8] }}>
        <View style={{ gap: spacing[4] }}>
          {heading("Timeline")}
          <Chips
            accessibilityLabel="Date range"
            options={presets.map(({ id, label }) => ({ value: id, label }))}
            value={activePreset ? [activePreset.id] : []}
            onChange={(ids) => {
              const preset = presets.find((item) => item.id === ids[0]);
              setDraft((current) => ({
                ...current,
                from: preset?.from ?? "",
                to: preset?.to ?? "",
              }));
            }}
          />
          <View style={{ flexDirection: "row", gap: spacing[4] }}>
            <View style={{ flex: 1, gap: spacing[2] }}>
              <Text style={[textStyle("caption"), { color: colors.inkMuted, fontWeight: "700" }]}>
                FROM
              </Text>
              <DatePicker
                accessibilityLabel="From date"
                value={draft.from}
                max={draft.to || undefined}
                onChange={(from) => setDraft((current) => ({ ...current, from }))}
              />
            </View>
            <View style={{ flex: 1, gap: spacing[2] }}>
              <Text style={[textStyle("caption"), { color: colors.inkMuted, fontWeight: "700" }]}>
                TO
              </Text>
              <DatePicker
                accessibilityLabel="To date"
                value={draft.to}
                min={draft.from || undefined}
                invalid={backwards}
                onChange={(to) => setDraft((current) => ({ ...current, to }))}
              />
            </View>
          </View>
          {backwards ? (
            <Text style={[textStyle("footnote"), { color: colors.danger }]}>
              Must be after the start date.
            </Text>
          ) : (
            hint(
              draft.from || draft.to
                ? "Showing sales in this period."
                : "Showing every date.",
            )
          )}
        </View>

        <View style={{ gap: spacing[4] }}>
          {heading("Payment method")}
          <Chips
            multiple
            accessibilityLabel="Payment methods"
            options={METHOD_OPTIONS}
            value={draft.methods}
            onChange={(methods) => setDraft((current) => ({ ...current, methods }))}
          />
          {hint(draft.methods.length === 0 ? "Showing every method." : "Pick as many as you like.")}
        </View>

        <View style={{ gap: spacing[4] }}>
          {heading("Received into")}
          <Chips
            multiple
            accessibilityLabel="Accounts the money was received into"
            options={ACCOUNT_OPTIONS}
            value={draft.accounts}
            onChange={(accounts) => setDraft((current) => ({ ...current, accounts }))}
          />
          {hint(draft.accounts.length === 0 ? "Showing every account." : "Pick as many as you like.")}
        </View>
      </View>
    </SidePanel>
  );
}
