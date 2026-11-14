import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { Pressable, Text, View } from "react-native";

export interface ChipOption {
  value: string;
  label: string;
}

interface ChipsProps {
  options: ChipOption[];
  /** The chosen values. Single choice holds one; empty means nothing chosen. */
  value: string[];
  onChange: (next: string[]) => void;
  /** Pick as many as you like (the admin's MultiChips). Off: one at a time (Chips). */
  multiple?: boolean;
  accessibilityLabel: string;
}

/** Tap-to-choose pills, wrapping onto as many rows as needed. */
export default function Chips({
  options,
  value,
  onChange,
  multiple,
  accessibilityLabel,
}: ChipsProps) {
  const { colors, spacing, radius } = useTheme();

  function toggle(option: string) {
    if (multiple) {
      onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option]);
    } else {
      onChange(value.includes(option) ? [] : [option]);
    }
  }

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing[3] }}
    >
      {options.map((option) => {
        const active = value.includes(option.value);
        return (
          <Pressable
            key={option.value}
            onPress={() => toggle(option.value)}
            accessibilityRole={multiple ? "checkbox" : "radio"}
            accessibilityState={multiple ? { checked: active } : { selected: active }}
            style={({ pressed }) => ({
              minHeight: 48,
              paddingHorizontal: spacing[5],
              borderRadius: radius.md,
              justifyContent: "center",
              backgroundColor: active ? colors.accent : colors.surfaceSunken,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text
              style={[
                textStyle("callout"),
                { color: active ? colors.onAccent : colors.ink, fontWeight: "600" },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
