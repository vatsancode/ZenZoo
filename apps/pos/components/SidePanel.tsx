import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useScreen } from "./useScreen";

// Quick enough to feel instant, slow enough to see where the panel came from.
const SLIDE_MS = 200;

interface SidePanelProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Pinned under the form, e.g. Cancel and Save. */
  footer?: ReactNode;
  width?: number;
  children: ReactNode;
}

/** A panel that slides in from the right edge over the screen (the admin's "Sheet"). */
export default function SidePanel({
  open,
  onClose,
  title,
  footer,
  width = 600,
  children,
}: SidePanelProps) {
  const { colors, spacing, radius, elevation } = useTheme();
  const { width: screenWidth, short, insets } = useScreen();
  const panelWidth = Math.min(width, screenWidth) + insets.right;
  const bar = short ? spacing[3] : spacing[5];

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

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1, flexDirection: "row" }}>
        {/* Dimmed backdrop: tapping it closes the panel. */}
        <Animated.View
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: "rgba(0, 0, 0, 0.4)",
            opacity: progress,
          }}
        >
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close panel" />
        </Animated.View>

        <View style={{ flex: 1 }} pointerEvents="none" />
        <Animated.View
          style={{
            width: panelWidth,
            paddingRight: insets.right,
            backgroundColor: colors.surfaceRaised,
            transform: [
              {
                translateX: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [panelWidth, 0],
                }),
              },
            ],
            ...elevation.lg.native,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: spacing[5],
              paddingTop: bar + insets.top,
              paddingBottom: bar,
              borderBottomWidth: 1,
              borderBottomColor: colors.inkFaint,
            }}
          >
            <Text style={[textStyle("title3"), { color: colors.ink, flex: 1 }]}>{title}</Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: radius.md,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.surfaceSunken,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text style={[textStyle("title3"), { color: colors.ink }]}>{"✕"}</Text>
            </Pressable>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: spacing[5], gap: spacing[5] }}
          >
            {children}
          </ScrollView>

          {footer ? (
            <View
              style={{
                paddingHorizontal: spacing[5],
                paddingTop: bar,
                paddingBottom: bar + insets.bottom,
                borderTopWidth: 1,
                borderTopColor: colors.inkFaint,
              }}
            >
              {footer}
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}
