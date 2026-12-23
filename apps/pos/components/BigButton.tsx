import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { ActivityIndicator, Pressable, Text } from "react-native";
import { useScreen } from "./useScreen";

interface BigButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "secondary";
}

// Large touch target for use in a hurry. The shared Button is a fixed 44px; if
// more apps need this it belongs in ui-native as a size option.
export default function BigButton({
  label,
  onPress,
  loading,
  disabled,
  variant = "primary",
}: BigButtonProps) {
  const { colors, radius } = useTheme();
  const { short } = useScreen();
  const isDisabled = disabled || loading;
  const primary = variant === "primary";

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      style={({ pressed }) => ({
        height: short ? 52 : 72,
        borderRadius: radius.full,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: primary ? colors.accent : colors.surfaceSunken,
        opacity: isDisabled ? 0.4 : pressed ? 0.85 : 1,
      })}
    >
      {loading ? (
        <ActivityIndicator color={primary ? colors.onAccent : colors.ink} />
      ) : (
        <Text style={[textStyle("title3"), { color: primary ? colors.onAccent : colors.ink }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}
