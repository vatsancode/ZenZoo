import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import MenuIcon from "../../components/MenuIcon";
import SideMenu from "../../components/SideMenu";
import PrinterSection from "./PrinterSection";

const WIDE_BREAKPOINT = 900;

/** Settings that belong to this till (not the store): today the receipt printer. */
export default function SettingsScreen() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceCanvas }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: wide ? spacing[8] : spacing[4], gap: spacing[5] }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[4] }}>
          <Pressable
            onPress={() => setMenuOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            style={({ pressed }) => ({
              width: 56,
              height: 56,
              borderRadius: radius.md,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.surfaceSunken,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <MenuIcon color={colors.ink} />
          </Pressable>
          <Text style={[textStyle("title1"), { color: colors.ink }]}>Settings</Text>
        </View>

        <View style={{ maxWidth: 720, width: "100%", alignSelf: wide ? "flex-start" : "stretch" }}>
          <PrinterSection />
        </View>
      </ScrollView>

      <SideMenu open={menuOpen} onClose={() => setMenuOpen(false)} current="settings" />
    </View>
  );
}
