import { useTheme } from "@zenzoo/design-tokens";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Keeps every screen clear of the status bar, notch and home bar. Popups do this themselves. */
export default function ScreenArea({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const { top, right, bottom, left } = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        paddingTop: top,
        paddingRight: right,
        paddingBottom: bottom,
        paddingLeft: left,
        backgroundColor: colors.surfaceCanvas,
      }}
    >
      {children}
    </View>
  );
}
