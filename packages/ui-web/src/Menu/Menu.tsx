"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconButton } from "../IconButton";
import { textStyle } from "../internal/textStyle";

export interface MenuItem {
  label: string;
  onSelect: () => void;
  /** "danger" is for choices that switch something off or remove it. */
  tone?: "default" | "danger";
  disabled?: boolean;
}

export interface MenuProps {
  /** What the three-dot button is for, such as "Actions for Anna Nagar". Tooltip and screen readers. */
  label: string;
  items: MenuItem[];
}

const MENU_WIDTH = 180;

/**
 * A three-dot button that opens a short list of choices beneath it. The list is drawn over the
 * page, so a table row or card doesn't clip it. Closes on a pick, a click outside, or Escape.
 */
export function Menu({ label, items }: MenuProps) {
  const { colors, radius, spacing, elevation } = useTheme();
  const buttonRef = useRef<HTMLSpanElement>(null);
  const [anchor, setAnchor] = useState<{ top: number; right: number } | null>(null);

  useEffect(() => {
    if (!anchor) return;
    const close = () => setAnchor(null);
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("keydown", handleKeyDown);
    // The list is fixed to the screen, so it would drift off its button if the page moved.
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [anchor]);

  function toggle() {
    if (anchor) {
      setAnchor(null);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    setAnchor({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
  }

  return (
    <span ref={buttonRef} style={{ display: "inline-flex" }}>
      <IconButton icon="more" label={label} onClick={toggle} />
      {anchor && typeof document !== "undefined"
        ? createPortal(
            <div role="presentation" onClick={() => setAnchor(null)} style={{ position: "fixed", inset: 0 }}>
              <div
                role="menu"
                aria-label={label}
                onClick={(event) => event.stopPropagation()}
                style={{
                  position: "fixed",
                  top: anchor.top,
                  right: anchor.right,
                  width: MENU_WIDTH,
                  padding: spacing[2],
                  borderRadius: radius.lg,
                  backgroundColor: colors.surfaceRaised,
                  boxShadow: elevation.lg.web,
                }}
              >
                {items.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    onClick={() => {
                      setAnchor(null);
                      item.onSelect();
                    }}
                    style={{
                      ...textStyle("callout"),
                      display: "block",
                      width: "100%",
                      padding: `${spacing[3]}px ${spacing[4]}px`,
                      border: "none",
                      borderRadius: radius.md,
                      background: "none",
                      textAlign: "left",
                      color: item.tone === "danger" ? colors.danger : colors.ink,
                      opacity: item.disabled ? 0.4 : 1,
                      cursor: item.disabled ? "not-allowed" : "pointer",
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}
