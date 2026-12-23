import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { useScreen } from "./useScreen";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

const pad = (value: number) => String(value).padStart(2, "0");
const iso = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;

function todayIso(): string {
  const now = new Date();
  return iso(now.getFullYear(), now.getMonth(), now.getDate());
}

function parse(value: string): { year: number; month: number } | null {
  const [year, month] = value.split("-").map(Number);
  return year && month ? { year, month: month - 1 } : null;
}

function display(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return year && month && day ? `${day} ${SHORT_MONTHS[month - 1]} ${year}` : value;
}

interface DatePickerProps {
  /** ISO date, YYYY-MM-DD, or "" for none. */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  accessibilityLabel: string;
  /** Earliest / latest date that can be picked, ISO. */
  min?: string;
  max?: string;
  invalid?: boolean;
}

/** A date field that opens a month calendar (the admin's DatePicker). */
export default function DatePicker({
  value,
  onChange,
  placeholder = "Any date",
  accessibilityLabel,
  min,
  max,
  invalid,
}: DatePickerProps) {
  const { colors, spacing, radius, elevation } = useTheme();
  const { height, short } = useScreen();
  // On a sideways phone the calendar's buttons share one line and the days shrink, so six weeks fit.
  const dayHeight = short ? Math.max(30, Math.min(48, Math.floor((height - 124) / 6))) : 48;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ year: 0, month: 0 });

  function show() {
    const start = parse(value) ?? parse(todayIso()) ?? { year: 2026, month: 0 };
    setView(start);
    setOpen(true);
  }

  function shift(months: number) {
    setView((current) => {
      const total = current.year * 12 + current.month + months;
      return { year: Math.floor(total / 12), month: total % 12 };
    });
  }

  // Monday-first grid: blanks before the 1st, then every day of the month.
  const firstWeekday = (new Date(view.year, view.month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  const today = todayIso();

  function pick(day: number) {
    onChange(iso(view.year, view.month, day));
    setOpen(false);
  }

  const navButton = (glyph: string, label: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: short ? 40 : 48,
        height: short ? 40 : 48,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surfaceSunken,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={[textStyle("title3"), { color: colors.ink }]}>{glyph}</Text>
    </Pressable>
  );

  const clearButton = (
    <Pressable
      onPress={() => {
        onChange("");
        setOpen(false);
      }}
      accessibilityRole="button"
      style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: spacing[2] }}
    >
      <Text style={[textStyle("callout"), { color: colors.inkMuted, fontWeight: "700" }]}>
        Clear
      </Text>
    </Pressable>
  );
  const todayButton = (
    <Pressable
      onPress={() => {
        const outOfRange = (min !== undefined && today < min) || (max !== undefined && today > max);
        if (outOfRange) return;
        onChange(today);
        setOpen(false);
      }}
      accessibilityRole="button"
      style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: spacing[2] }}
    >
      <Text style={[textStyle("callout"), { color: colors.accent, fontWeight: "700" }]}>
        Today
      </Text>
    </Pressable>
  );

  return (
    <>
      <Pressable
        onPress={show}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => ({
          height: 56,
          paddingHorizontal: spacing[4],
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: invalid ? colors.danger : colors.inkFaint,
          backgroundColor: colors.surfaceRaised,
          justifyContent: "center",
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Text
          style={[textStyle("body"), { color: value ? colors.ink : colors.inkMuted }]}
          numberOfLines={1}
        >
          {value ? display(value) : placeholder}
        </Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: short ? spacing[2] : spacing[4] }}>
          <Pressable
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              backgroundColor: "rgba(0, 0, 0, 0.4)",
            }}
            onPress={() => setOpen(false)}
            accessibilityLabel="Close calendar"
          />
          <View
            style={{
              width: 380,
              maxWidth: "100%",
              gap: short ? spacing[2] : spacing[4],
              padding: short ? spacing[3] : spacing[5],
              borderRadius: radius.lg,
              backgroundColor: colors.surfaceRaised,
              ...elevation.lg.native,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              {short ? clearButton : null}
              {navButton("‹", "Previous month", () => shift(-1))}
              <Text style={[textStyle("headline"), { color: colors.ink }]}>
                {MONTHS[view.month]} {view.year}
              </Text>
              {navButton("›", "Next month", () => shift(1))}
              {short ? todayButton : null}
            </View>

            <View style={{ flexDirection: "row" }}>
              {WEEKDAYS.map((weekday) => (
                <Text
                  key={weekday}
                  style={[
                    textStyle("caption"),
                    { flex: 1, textAlign: "center", color: colors.inkMuted, fontWeight: "700" },
                  ]}
                >
                  {weekday}
                </Text>
              ))}
            </View>

            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {cells.map((day, index) => {
                if (day === null) return <View key={`blank-${index}`} style={{ width: `${100 / 7}%`, height: dayHeight }} />;
                const date = iso(view.year, view.month, day);
                const disabled = (min !== undefined && date < min) || (max !== undefined && date > max);
                const selected = date === value;
                return (
                  <View key={date} style={{ width: `${100 / 7}%`, height: dayHeight, padding: 2 }}>
                    <Pressable
                      onPress={() => pick(day)}
                      disabled={disabled}
                      accessibilityRole="button"
                      accessibilityLabel={display(date)}
                      accessibilityState={{ selected, disabled }}
                      style={({ pressed }) => ({
                        flex: 1,
                        borderRadius: radius.md,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: selected ? colors.accent : "transparent",
                        borderWidth: date === today && !selected ? 1 : 0,
                        borderColor: colors.accent,
                        opacity: disabled ? 0.3 : pressed ? 0.7 : 1,
                      })}
                    >
                      <Text
                        style={[
                          textStyle("body"),
                          { color: selected ? colors.onAccent : colors.ink, fontWeight: selected ? "700" : "500" },
                        ]}
                      >
                        {day}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>

            {short ? null : (
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                {clearButton}
                {todayButton}
              </View>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}
