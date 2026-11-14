import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { Text, View } from "react-native";

export type BadgeTone = "neutral" | "success" | "warning" | "danger";

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
}

/** A small status pill (the admin's Badge). */
export default function Badge({ label, tone = "neutral" }: BadgeProps) {
  const { colors, spacing, radius } = useTheme();
  const color =
    tone === "success"
      ? colors.success
      : tone === "warning"
        ? colors.warning
        : tone === "danger"
          ? colors.danger
          : colors.inkMuted;
  return (
    <View
      style={{
        alignSelf: "flex-start",
        paddingHorizontal: spacing[3],
        paddingVertical: spacing[1],
        borderRadius: radius.full,
        // The status colour at low strength, so the pill reads on light and dark alike.
        backgroundColor: tone === "neutral" ? colors.surfaceSunken : `${color}26`,
      }}
    >
      <Text style={[textStyle("caption"), { color, fontWeight: "700" }]}>{label}</Text>
    </View>
  );
}
