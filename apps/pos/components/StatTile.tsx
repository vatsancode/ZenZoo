import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { Text, View, type ViewProps } from "react-native";
import { useScreen } from "./useScreen";

interface StatTileProps {
  label: string;
  value: string;
  hint?: string;
}

/** One headline figure with a small caption (the admin's StatTile). */
export default function StatTile({ label, value, hint }: StatTileProps) {
  const { colors, spacing, radius } = useTheme();
  const { wide, short } = useScreen();
  // Narrow enough that a phone fits two to a line, and a sideways phone or small tablet all four.
  const small = !wide || short;
  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: small ? 130 : 200,
        gap: spacing[1],
        padding: small ? spacing[4] : spacing[5],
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
  const { phone } = useScreen();
  return (
    <View
      style={[
        { flexDirection: "row", flexWrap: "wrap", gap: phone ? spacing[3] : spacing[4] },
        style,
      ]}
    >
      {children}
    </View>
  );
}
