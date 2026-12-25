import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { Text, View } from "react-native";
import { useUploadStatus } from "../upload/useUploadStatus";
import { useTillStatus } from "./useTillStatus";

/** Says when the till has been offline too long, and that its unsent sales are safe. */
export default function TillNotice() {
  const { colors, spacing, radius } = useTheme();
  const { notice } = useTillStatus();
  const { waiting } = useUploadStatus();
  if (!notice) return null;

  return (
    <View
      accessibilityRole="alert"
      style={{
        gap: spacing[1],
        padding: spacing[4],
        borderRadius: radius.lg,
        backgroundColor: colors.surfaceSunken,
      }}
    >
      <Text style={[textStyle("callout"), { color: colors[notice.tone], fontWeight: "700" }]}>
        {notice.text}
      </Text>
      {waiting > 0 ? (
        <Text style={[textStyle("callout"), { color: colors.ink }]}>
          {waiting === 1 ? "1 sale is" : `${waiting} sales are`} saved on this till and will upload
          when it is online.
        </Text>
      ) : null}
    </View>
  );
}
