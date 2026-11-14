import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { Text, View, type ViewProps } from "react-native";

interface StatTileProps {
  label: string;
  value: string;
  hint?: string;
}

/** One headline figure with a small caption (the admin's StatTile). */
export default function StatTile({ label, value, hint }: StatTileProps) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: 200,
        gap: spacing[1],
        padding: spacing[5],
        borderRadius: radius.lg,
        backgroundColor: colors.surfaceRaised,
        borderWidth: 1,
        borderColor: colors.inkFaint,
      }}
    >
      <Text style={[textStyle("caption"), { color: colors.inkMuted, fontWeight: "700" }]}>
        {label.toUpperCase()}
      </Text>
      <Text style={[textStyle("title2"), { color: colors.ink }]} numberOfLines={1}>
        {value}
      </Text>
      {hint ? (
        <Text style={[textStyle("footnote"), { color: colors.inkMuted }]} numberOfLines={2}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** Lays tiles side by side, wrapping on a narrow screen. */
export function StatRow({ children, style }: ViewProps) {
  const { spacing } = useTheme();
  return (
    <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: spacing[4] }, style]}>
      {children}
    </View>
  );
}
