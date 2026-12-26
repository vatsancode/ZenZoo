import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { isKitchen, isTable } from "../services/api/deviceSession";
import { usePairedTill } from "./usePairedTill";
import { useScreen } from "./useScreen";

export type MenuTarget = "billing" | "sales" | "catalogue" | "settings" | "kitchen";

interface MenuItem {
  id: MenuTarget;
  label: string;
  href: `/${MenuTarget}`;
}

// The first one stays open at the bottom; see go().
const TILL_ITEMS: MenuItem[] = [
  { id: "billing", label: "Billing", href: "/billing" },
  { id: "sales", label: "Sales", href: "/sales" },
  { id: "catalogue", label: "Catalogue", href: "/catalogue" },
  { id: "settings", label: "Settings", href: "/settings" },
];
// Table tablets take orders only: nothing about money already earned, and no switching items off.
const TABLE_ITEMS: MenuItem[] = [
  { id: "billing", label: "Billing", href: "/billing" },
  { id: "settings", label: "Settings", href: "/settings" },
];
const KITCHEN_ITEMS: MenuItem[] = [
  { id: "kitchen", label: "Kitchen orders", href: "/kitchen" },
  { id: "settings", label: "Settings", href: "/settings" },
];

const DRAWER_WIDTH = 300;
// Quick enough to feel instant, slow enough to see where the menu came from.
const SLIDE_MS = 160;

interface SideMenuProps {
  open: boolean;
  onClose: () => void;
  /** The screen the menu was opened from. */
  current: MenuTarget;
}

/** The sidebar behind the hamburger icon: slides in from the left edge. */
export default function SideMenu({ open, onClose, current }: SideMenuProps) {
  const { colors, spacing, radius, elevation } = useTheme();
  const { width: screenWidth, short, insets } = useScreen();
  const router = useRouter();
  const tablet = usePairedTill();
  const items = !tablet
    ? []
    : isKitchen(tablet)
      ? KITCHEN_ITEMS
      : isTable(tablet)
        ? TABLE_ITEMS
        : TILL_ITEMS;
  const home = items[0]?.id;
  const drawerWidth = Math.min(DRAWER_WIDTH, screenWidth * 0.85) + insets.left;

  // The Modal stays on screen until the slide-out has finished.
  const [mounted, setMounted] = useState(open);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: SLIDE_MS,
      easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    });
    if (open) {
      setMounted(true);
      animation.start();
    } else {
      animation.start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
    return () => animation.stop();
  }, [open, progress]);

  function go(item: MenuItem) {
    onClose();
    if (item.id === current) return;
    // Billing (or the kitchen's orders) stays open at the bottom with at most one other page on top. Pages are closed or swapped, never reordered: Android can keep showing the old one.
    if (item.id === home) router.dismissTo(item.href);
    else if (current === home) router.navigate(item.href);
    else router.replace(item.href);
  }

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1, flexDirection: "row" }}>
        {/* Dimmed backdrop: tapping it closes the menu. */}
        <Animated.View
          style={{
            ...absoluteFill,
            backgroundColor: "rgba(0, 0, 0, 0.4)",
            opacity: progress,
          }}
        >
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close menu" />
        </Animated.View>

        <Animated.View
          style={{
            width: drawerWidth,
            backgroundColor: colors.surfaceRaised,
            paddingTop: (short ? spacing[3] : spacing[5]) + insets.top,
            paddingBottom: (short ? spacing[3] : spacing[5]) + insets.bottom,
            paddingLeft: spacing[5] + insets.left,
            paddingRight: spacing[5],
            gap: short ? spacing[3] : spacing[6],
            transform: [
              {
                translateX: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-drawerWidth, 0],
                }),
              },
            ],
            ...elevation.lg.native,
          }}
        >
          <View style={{ gap: spacing[1], paddingTop: spacing[2] }}>
            <Text style={[textStyle("title2"), { color: colors.ink }]}>ZenZoo POS</Text>
            <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
              {tablet ? `${tablet.tillName} · ${tablet.storeName}` : ""}
            </Text>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing[2] }}
          >
            {items.map((item) => {
              const active = item.id === current;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => go(item)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => ({
                    height: short ? 52 : 64,
                    paddingHorizontal: spacing[5],
                    borderRadius: radius.md,
                    justifyContent: "center",
                    backgroundColor: active ? colors.accent : "transparent",
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Text
                    style={[
                      textStyle("body"),
                      { color: active ? colors.onAccent : colors.ink, fontWeight: "700" },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const absoluteFill = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;
