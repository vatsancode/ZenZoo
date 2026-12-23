"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Icon, Skeleton, textStyle, type IconName } from "@zenzoo/ui-web";
import Link from "next/link";
import { useAccess } from "../lib/access";

/**
 * What the Revenue or Expenses overview shows when there is nothing in the range: a quiet icon,
 * what is missing, what will appear once there is something, and one way to get started.
 */
export default function OverviewEmpty({
  icon,
  title,
  text,
  actionHref,
  actionLabel,
}: {
  icon: IconName;
  title: string;
  text: string;
  /** Where the one action goes; left out, or not allowed for this role, it is not shown. */
  actionHref?: string;
  actionLabel?: string;
}) {
  const { colors, radius, spacing } = useTheme();
  const { canOpen } = useAccess();
  const showAction = actionHref && actionLabel && canOpen(actionHref);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        gap: spacing[3],
        padding: `${spacing[10]}px ${spacing[5]}px`,
        borderRadius: radius.lg,
        backgroundColor: colors.surfaceSunken,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 56,
          height: 56,
          borderRadius: radius.full,
          backgroundColor: colors.surfaceRaised,
          color: colors.inkMuted,
        }}
      >
        <Icon name={icon} size={24} />
      </span>
      <div style={{ ...textStyle("headline"), color: colors.ink }}>{title}</div>
      <div style={{ ...textStyle("callout"), color: colors.inkMuted, maxWidth: 380 }}>{text}</div>
      {showAction ? (
        <Link
          href={actionHref}
          style={{
            ...textStyle("headline"),
            display: "inline-flex",
            alignItems: "center",
            height: 44,
            marginTop: spacing[2],
            paddingInline: spacing[6],
            borderRadius: radius.full,
            backgroundColor: colors.accent,
            color: colors.onAccent,
            textDecoration: "none",
          }}
        >
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}

/** Grey stand-ins for the overview while its figures arrive, laid out like the real thing. */
export function OverviewSkeleton() {
  const { spacing } = useTheme();
  return (
    <div
      role="status"
      aria-label="Loading"
      style={{ display: "flex", flexDirection: "column", gap: spacing[5] }}
    >
      <div style={{ display: "flex", gap: spacing[8] }}>
        <Skeleton variant="block" width={120} height={44} />
        <Skeleton variant="block" width={120} height={44} />
        <Skeleton variant="block" width={120} height={44} />
      </div>
      <Skeleton variant="block" height={14} />
      {[0, 1, 2, 3].map((row) => (
        <Skeleton key={row} variant="line" text="body" />
      ))}
    </div>
  );
}
