"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, Icon, textStyle, useScreenSize } from "@zenzoo/ui-web";
import { useNavigate } from "../lib/useNavigate";
import type { ReactNode } from "react";

/** Round icon-only back button, then the page title with a line of detail beneath it. */
export default function PageHeader({
  title,
  subtitle,
  backHref,
  backLabel,
  action,
  actionBelow = false,
}: {
  /** Usually text; a placeholder while the page's data is loading. */
  title: ReactNode;
  subtitle?: ReactNode;
  backHref: string;
  backLabel: string;
  /** Sits at the right edge, level with the title. */
  action?: ReactNode;
  /**
   * For two or more buttons: on a phone the action gets its own full-width line under the title,
   * and on a tablet it drops there only when the title would be squeezed.
   */
  actionBelow?: boolean;
}) {
  const { colors, spacing } = useTheme();
  const router = useNavigate();
  const screen = useScreenSize();
  const isMobile = screen === "mobile";
  const wraps = isMobile || (screen === "tablet" && actionBelow);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        // On a small screen, buttons that don't fit beside the title go under it.
        flexWrap: wraps ? "wrap" : undefined,
        gap: isMobile ? `${spacing[5]}px ${spacing[3]}px` : spacing[4],
        marginBottom: spacing[6],
      }}
    >
      <Button
        variant="secondary"
        aria-label={backLabel}
        title={backLabel}
        onClick={() => router.push(backHref)}
        style={{ width: 44, paddingInline: 0, flexShrink: 0 }}
      >
        <Icon name="back" size={20} />
      </Button>
      <div style={{ flex: isMobile ? "1 1 160px" : wraps ? "1 1 240px" : 1, minWidth: 0 }}>
        <h1 style={{ ...textStyle("title1"), color: colors.ink, margin: 0 }}>{title}</h1>
        {subtitle ? (
          <p
            style={{
              ...textStyle("callout"),
              color: colors.inkMuted,
              margin: `${spacing[1]}px 0 0`,
            }}
          >
            {subtitle}
          </p>
        ) : null}
      </div>
      {action ? (
        <div
          style={{
            flexShrink: 0,
            width: isMobile && actionBelow ? "100%" : undefined,
            maxWidth: wraps ? "100%" : undefined,
          }}
        >
          {action}
        </div>
      ) : null}
    </div>
  );
}
