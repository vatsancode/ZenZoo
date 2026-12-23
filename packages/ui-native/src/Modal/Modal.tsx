import { useTheme } from "@zenzoo/design-tokens";
import type { ReactNode } from "react";
import { Modal as RNModal, Pressable, useWindowDimensions } from "react-native";

/** Under this width or height the popup is on a phone, and gives its margins back to its content. */
const TIGHT = 600;

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Fade in and out. Default true; pass false for a popup that must appear instantly. */
  animated?: boolean;
}

export function Modal({ open, onClose, children, animated = true }: ModalProps) {
  const { colors, radius, spacing, elevation } = useTheme();
  const { width, height } = useWindowDimensions();
  const narrow = width < TIGHT;
  const tight = narrow || height < TIGHT;

  return (
    <RNModal visible={open} transparent animationType={animated ? "fade" : "none"} onRequestClose={onClose}>
      <Pressable
        style={{
          flex: 1,
          backgroundColor: "rgba(0, 0, 0, 0.4)",
          alignItems: "center",
          justifyContent: "center",
          padding: tight ? spacing[4] : spacing[8],
        }}
        onPress={onClose}
      >
        <Pressable
          style={{
            backgroundColor: colors.surfaceRaised,
            borderRadius: radius.xl,
            padding: tight ? spacing[5] : spacing[8],
            minWidth: 280,
            maxWidth: narrow ? "100%" : "90%",
            // Never taller than the screen: content that can grow scrolls inside.
            maxHeight: "100%",
            ...elevation.lg.native,
          }}
        >
          {children}
        </Pressable>
      </Pressable>
    </RNModal>
  );
}
