import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

interface CheckBoxProps {
  /** true, false, or "mixed" for some-but-not-all. */
  checked: boolean | "mixed";
  onChange: (next: boolean) => void;
  disabled?: boolean;
  children?: ReactNode;
}

/** A tick box with an optional label beside it. The whole row is the tap target. */
export default function CheckBox({ checked, onChange, disabled, children }: CheckBoxProps) {
  const { colors, spacing, radius } = useTheme();
  const on = checked === true || checked === "mixed";

  return (
    <Pressable
      onPress={() => onChange(checked !== true)}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[3],
        minHeight: 44,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: radius.sm ?? 6,
          borderWidth: 2,
          borderColor: on ? colors.accent : colors.inkFaint,
          backgroundColor: on ? colors.accent : "transparent",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {on ? (
          <Text style={[textStyle("callout"), { color: colors.onAccent, fontWeight: "700" }]}>
            {checked === "mixed" ? "−" : "✓"}
          </Text>
        ) : null}
      </View>
      {children}
    </Pressable>
  );
}
