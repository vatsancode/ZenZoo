"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, Modal, textStyle } from "@zenzoo/ui-web";
import { useEffect, useRef, useState } from "react";
import { setNegativeBalanceConfirm } from "../lib/apiFetch";

/** Asks before a payment, expense, transfer or refund takes an account below zero. */
export default function NegativeBalanceDialog() {
  const { colors, spacing } = useTheme();
  const [open, setOpen] = useState(false);
  const answer = useRef<((yes: boolean) => void) | null>(null);

  useEffect(() => {
    setNegativeBalanceConfirm(
      () =>
        new Promise<boolean>((resolve) => {
          answer.current = resolve;
          setOpen(true);
        }),
    );
    return () => setNegativeBalanceConfirm(null);
  }, []);

  function close(yes: boolean) {
    setOpen(false);
    answer.current?.(yes);
    answer.current = null;
  }

  return (
    <Modal open={open} onClose={() => close(false)}>
      <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
        <div style={{ ...textStyle("title3"), color: colors.ink }}>Account will go below ₹0</div>
        <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>
          This takes out more than the account shows. Money received may not be recorded yet. Save
          anyway?
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: spacing[3] }}>
          <Button variant="secondary" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button onClick={() => close(true)}>Save anyway</Button>
        </div>
      </div>
    </Modal>
  );
}
