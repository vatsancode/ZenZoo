import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { ActivityIndicator, Pressable, Text } from "react-native";
import { useScreen } from "./useScreen";

interface BigButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "danger" | "success";
  /** Small sits inside a card. */
  size?: "large" | "small";
}

// Large touch target for use in a hurry. The shared Button is a fixed 44px; if
// more apps need this it belongs in ui-native as a size option.
export default function BigButton({
  label,
  onPress,
  loading,
  disabled,
  variant = "primary",
  size = "large",
}: BigButtonProps) {
  const { colors, radius } = useTheme();
  const { short } = useScreen();
  const isDisabled = disabled || loading;
  const small = size === "small";
  const fill = {
    primary: colors.accent,
    secondary: colors.surfaceSunken,
    danger: colors.danger,
    success: colors.success,
  }[variant];
  const ink = variant === "secondary" ? colors.ink : colors.onAccent;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      style={({ pressed }) => ({
        height: small ? 48 : short ? 52 : 72,
        borderRadius: radius.full,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: fill,
        opacity: isDisabled ? 0.4 : pressed ? 0.85 : 1,
      })}
    >
      {loading ? (
        <ActivityIndicator color={ink} />
      ) : (
        <Text
          numberOfLines={1}
          style={[
            small ? textStyle("callout") : textStyle("title3"),
            { color: ink, ...(small ? { fontWeight: "700" as const } : null) },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}
