import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { useEffect, type ReactNode } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { useScreen } from "../../components/useScreen";

interface PinPadProps {
  length: number;
  value: string;
  invalid?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
  /** Shown above the dots: the title. */
  heading: ReactNode;
  /** Shown after the keys (beside them on a sideways phone): what went wrong. */
  message: ReactNode;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "back"] as const;

export default function PinPad({
  length,
  value,
  invalid,
  disabled,
  onChange,
  heading,
  message,
}: PinPadProps) {
  const { colors, spacing, radius } = useTheme();
  const { width, height, short, sideBySide } = useScreen();
  // A phone held sideways has no height to spare: the keys sit beside the title, not under it.
  const beside = short && sideBySide;

  // Fill the screen: keys grow with the window so they stay easy to hit in a rush.
  const gap = beside ? spacing[2] : spacing[3];
  const padWidth = beside ? Math.min(width * 0.5, 420) : Math.min(width - spacing[6] * 2, 560);
  const keyWidth = Math.floor((padWidth - gap * 2) / 3);
  const keyHeight = beside
    ? Math.max(48, Math.min(96, Math.floor((height - spacing[4] * 2 - gap * 3) / 4)))
    : Math.max(64, Math.min(112, Math.floor((height - 340 - gap * 3) / 4)));
  const dotSize = keyHeight >= 90 ? 22 : 18;

  function press(key: (typeof KEYS)[number]) {
    if (disabled || key === "") return;
    if (key === "back") {
      onChange(value.slice(0, -1));
      return;
    }
    if (value.length < length) onChange(value + key);
  }

  // Physical keyboard / number pad (browser preview, or a till with a keyboard).
  useEffect(() => {
    if (Platform.OS !== "web") return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key >= "0" && event.key <= "9" && event.key.length === 1) {
        press(event.key as (typeof KEYS)[number]);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        press("back");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const dots = (
    <View style={{ flexDirection: "row", gap: spacing[4] }} accessibilityLabel="PIN entry">
      {Array.from({ length }, (_, i) => (
        <View
          key={i}
          style={{
            width: dotSize,
            height: dotSize,
            borderRadius: radius.full,
            borderWidth: 2,
            borderColor: invalid ? colors.danger : colors.inkMuted,
            backgroundColor:
              i < value.length ? (invalid ? colors.danger : colors.ink) : "transparent",
          }}
        />
      ))}
    </View>
  );

  const keys = (
    <View style={{ width: padWidth, flexDirection: "row", flexWrap: "wrap", gap }}>
      {KEYS.map((key, i) =>
        key === "" ? (
          <View key={i} style={{ width: keyWidth, height: keyHeight }} />
        ) : (
          <Pressable
            key={i}
            onPress={() => press(key)}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={key === "back" ? "Delete" : key}
            style={({ pressed }) => ({
              width: keyWidth,
              height: keyHeight,
              borderRadius: radius.lg,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: pressed ? colors.accent : colors.surfaceSunken,
              opacity: disabled ? 0.4 : 1,
            })}
          >
            <Text style={[textStyle("title1"), { color: colors.ink, fontSize: 36 }]}>
              {key === "back" ? "⌫" : key}
            </Text>
          </Pressable>
        ),
      )}
    </View>
  );

  if (beside) {
    return (
      <View style={{ width: "100%", flexDirection: "row", alignItems: "center", gap: spacing[6] }}>
        <View style={{ flex: 1, alignItems: "center", gap: spacing[5] }}>
          {heading}
          {dots}
          {message}
        </View>
        {keys}
      </View>
    );
  }

  return (
    <View style={{ gap: spacing[6], alignItems: "center", width: "100%", maxWidth: 720 }}>
      {heading}
      <View style={{ gap: spacing[8], alignItems: "center" }}>
        {dots}
        {keys}
      </View>
      {message}
    </View>
  );
}
