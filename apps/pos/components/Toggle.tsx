import { useTheme } from "@zenzoo/design-tokens";
import { Pressable, View } from "react-native";

interface ToggleProps {
  value: boolean;
  onChange: (next: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
}

/** An on / off switch. The whole 56 x 44 area is the tap target. */
export default function Toggle({ value, onChange, accessibilityLabel, disabled }: ToggleProps) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      style={{ width: 56, height: 44, alignItems: "center", justifyContent: "center" }}
    >
      <View
        style={{
          width: 52,
          height: 30,
          borderRadius: radius.full,
          padding: 3,
          justifyContent: "center",
          backgroundColor: value ? colors.accent : colors.inkFaint,
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: radius.full,
            backgroundColor: colors.surfaceRaised,
            alignSelf: value ? "flex-end" : "flex-start",
          }}
        />
      </View>
    </Pressable>
  );
}
