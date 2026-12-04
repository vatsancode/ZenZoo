"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, Input, textStyle } from "@zenzoo/ui-web";
import { useState } from "react";
import { checkSaleFlag, type SaleFlag } from "../../lib/saleAttention";
import { FLAG_TITLE, flagLines } from "./flagWords";

interface FlagCardProps {
  flag: SaleFlag;
  /** Whether this person may mark it as checked (Sales: edit). */
  canCheck: boolean;
  onChecked: (flagId: string) => void;
}

/** One thing the server noticed about a till sale, with "Mark as checked" and an optional note. */
export default function FlagCard({ flag, canCheck, onChecked }: FlagCardProps) {
  const { colors, spacing, radius } = useTheme();
  const [noting, setNoting] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function check() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await checkSaleFlag(flag.id, note.trim() || undefined);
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
        flexDirection: "column",
        gap: spacing[2],
        padding: spacing[4],
        borderRadius: radius.md,
        backgroundColor: colors.surfaceSunken,
      }}
    >
      <div style={{ ...textStyle("bodyMedium"), color: colors.ink }}>
        {FLAG_TITLE[flag.kind] ?? "Noted by the server"}
      </div>
      {flagLines(flag.kind, flag.details).map((line, index) => (
        <div key={index} style={{ ...textStyle("callout"), color: colors.inkMuted }}>
          {line}
        </div>
      ))}
      {flag.kind === "stock_short" ? (
        <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
          This one closes by itself once the stock is settled.
        </div>
      ) : null}
      {canCheck ? (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: spacing[3] }}>
          {noting ? (
            <div style={{ flex: 1, minWidth: 220 }}>
              <Input
                aria-label="Note (optional)"
                placeholder="Note (optional)"
                maxLength={500}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
          ) : (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setNoting(true)}
              style={{ backgroundColor: "transparent", border: `1px solid ${colors.border}` }}
            >
              Add a note
            </Button>
          )}
          <Button type="button" variant="primary" disabled={busy} onClick={() => void check()}>
            {busy ? "Saving..." : "Mark as checked"}
          </Button>
        </div>
      ) : null}
      {error ? <div style={{ ...textStyle("footnote"), color: colors.danger }}>{error}</div> : null}
    </div>
  );
}
