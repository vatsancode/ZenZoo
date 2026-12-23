import { useTheme } from "@zenzoo/design-tokens";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function Modal({ open, onClose, children }: ModalProps) {
  const { colors, radius, spacing, elevation } = useTheme();
  // Full padding from 640px up; a phone gets less, so the content keeps its room.
  const padding = `clamp(${spacing[4]}px, 5vw, ${spacing[8]}px)`;

  if (!open || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      role="presentation"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: `color-mix(in srgb, ${colors.ink} 40%, transparent)`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding,
        boxSizing: "border-box",
        zIndex: 1000,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
        style={{
          backgroundColor: colors.surfaceRaised,
          borderRadius: radius.xl,
          padding,
          boxShadow: elevation.lg.web,
          minWidth: 320,
          maxWidth: "90vw",
          boxSizing: "border-box",
        }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
