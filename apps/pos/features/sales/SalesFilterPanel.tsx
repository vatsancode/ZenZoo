import { useTheme } from "@zenzoo/design-tokens";
import { Button, textStyle } from "@zenzoo/ui-native";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Chips from "../../components/Chips";
import DatePicker from "../../components/DatePicker";
import SidePanel from "../../components/SidePanel";
import type { HistoryFilters, UploadFilter } from "../../services/local-db/salesHistory";
import { datePresets } from "./dates";
import { useHistoryMethods } from "./useSalesHistory";

/** The filters the panel sets; the search box sits on the screen itself. */
export type SalesFilters = Omit<HistoryFilters, "search">;

export const NO_FILTERS: SalesFilters = { from: "", to: "", methods: [], upload: "all" };

/** What the Sales screen opens with: today's sales. */
export function todayFilters(): SalesFilters {
  const today = datePresets()[0]!;
  return { ...NO_FILTERS, from: today.from, to: today.to };
}

const UPLOAD_OPTIONS: { value: Exclude<UploadFilter, "all">; label: string }[] = [
  { value: "waiting", label: "Waiting" },
  { value: "needs_review", label: "Needs attention" },
  { value: "uploaded", label: "Uploaded" },
];

interface SalesFilterPanelProps {
  open: boolean;
  filters: SalesFilters;
  onClose: () => void;
  onApply: (filters: SalesFilters) => void;
}

/** The sales filters in a side panel: the timeline, the payment method and the upload state. */
export default function SalesFilterPanel({
  open,
  filters,
  onClose,
  onApply,
}: SalesFilterPanelProps) {
  const { colors, spacing } = useTheme();
  const [draft, setDraft] = useState<SalesFilters>(filters);
  const methods = useHistoryMethods(open);

  // Each time the panel opens, start from what is currently applied.
  useEffect(() => {
    if (open) setDraft(filters);
  }, [open, filters]);

  const presets = datePresets();
  const activePreset = presets.find(
    (preset) => preset.from === draft.from && preset.to === draft.to,
  );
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
            hint(draft.from || draft.to ? "Showing sales in this period." : "Showing every date.")
          )}
        </View>

        <View style={{ gap: spacing[4] }}>
          {heading("Payment method")}
          {methods.length === 0 ? (
            hint("No payments recorded on this till yet.")
          ) : (
            <>
              <Chips
                multiple
                accessibilityLabel="Payment methods"
                options={methods.map((name) => ({ value: name, label: name }))}
                value={draft.methods}
                onChange={(next) => setDraft((current) => ({ ...current, methods: next }))}
              />
              {hint(
                draft.methods.length === 0 ? "Showing every method." : "Pick as many as you like.",
              )}
            </>
          )}
        </View>

        <View style={{ gap: spacing[4] }}>
          {heading("Upload")}
          <Chips
            accessibilityLabel="Upload state"
            options={UPLOAD_OPTIONS}
            value={draft.upload === "all" ? [] : [draft.upload]}
            onChange={(next) =>
              setDraft((current) => ({
                ...current,
                upload: (next[0] as UploadFilter | undefined) ?? "all",
              }))
            }
          />
          {hint(
            draft.upload === "all"
              ? "Showing uploaded and unsent sales."
              : "Only sales in this state.",
          )}
        </View>
      </View>
    </SidePanel>
  );
}
