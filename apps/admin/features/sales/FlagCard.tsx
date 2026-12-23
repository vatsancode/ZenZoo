"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Badge, Button, textStyle, useScreenSize } from "@zenzoo/ui-web";
import { useState } from "react";
import { checkSaleFlag, type SaleFlag } from "../../lib/saleAttention";
import { FLAG_TITLE, flagLines } from "./flagWords";

interface FlagCardProps {
  flag: SaleFlag;
  /** Whether this person may mark it as checked (Sales: edit). */
  canCheck: boolean;
  onChecked: (flagId: string) => void;
}

/** One thing the server noticed about a till sale, with "Mark as checked". */
export default function FlagCard({ flag, canCheck, onChecked }: FlagCardProps) {
  const { colors, spacing, radius } = useTheme();
  const isMobile = useScreenSize() === "mobile";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function check() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await checkSaleFlag(flag.id);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onChecked(flag.id);
  }

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: spacing[4],
        padding: spacing[4],
        borderRadius: radius.md,
        backgroundColor: colors.surfaceSunken,
      }}
    >
      <div
        style={{
          flex: 1,
          minWidth: "min(240px, 100%)",
          display: "flex",
          flexDirection: "column",
          gap: spacing[1],
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: spacing[2] }}>
          <span style={{ ...textStyle("bodyMedium"), color: colors.ink }}>
            {FLAG_TITLE[flag.kind] ?? "Noted by the server"}
          </span>
          {flag.kind === "stock_short" ? <Badge>Closes by itself</Badge> : null}
        </div>
        {flagLines(flag.kind, flag.details).map((line, index) => (
          <div key={index} style={{ ...textStyle("callout"), color: colors.inkMuted }}>
            {line}
          </div>
        ))}
        {error ? (
          <div style={{ ...textStyle("footnote"), color: colors.danger }}>{error}</div>
        ) : null}
      </div>
      {/* "Add a note" is hidden until we decide where notes are shown
          (docs/needs-attention-actions.md, P4). */}
      {canCheck ? (
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() => void check()}
          style={
            isMobile ? { width: "100%", border: `1px solid ${colors.border}` } : { flexShrink: 0 }
          }
        >
          {busy ? "Saving..." : "Mark as checked"}
        </Button>
      ) : null}
    </div>
  );
}
