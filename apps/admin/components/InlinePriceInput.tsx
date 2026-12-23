"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { NumberInput, textStyle, useToast } from "@zenzoo/ui-web";
import { useRef, useState } from "react";
import { useSingleFlight } from "../lib/useSingleFlight";

/** Shared by the price and the box it turns into, so nothing moves when it is clicked. */
export const PRICE_BOX = {
  width: "100%",
  maxWidth: 140,
  height: 36,
  boxSizing: "border-box",
} as const;

interface InlinePriceInputProps {
  /** What is being priced, for screen readers. */
  itemName: string;
  price: number | undefined;
  /** False when a price of 0 is refused. */
  allowZero: boolean;
  /** Saves the new price. Resolves to the reason it failed, or null once saved. */
  onSave: (price: number) => Promise<string | null>;
  onClose: () => void;
}

/** Why the typed price can't be saved, or null when it can. */
function priceError(text: string, allowZero: boolean): string | null {
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(text)) return "Enter a price like 499 or 499.50.";
  return !allowZero && Number(text) === 0 ? "Enter a price above 0." : null;
}

/**
 * A price being changed right inside a table cell. Enter or clicking away saves, Escape puts the
 * old price back. After a mistake, Enter keeps the box open to correct it; clicking away closes it
 * with the old price, and the toast says why.
 */
export default function InlinePriceInput({
  itemName,
  price,
  allowZero,
  onSave,
  onClose,
}: InlinePriceInputProps) {
  const { spacing } = useTheme();
  const toast = useToast();
  const [text, setText] = useState(price === undefined ? "" : String(price));
  const [failed, setFailed] = useState(false);
  const { busy, run } = useSingleFlight();
  // Closing takes the box away, which can count as one more "clicked away".
  const closed = useRef(false);

  function close() {
    closed.current = true;
    onClose();
  }

  function finish(clickedAway: boolean) {
    if (closed.current) return;
    return run(async () => {
      const typed = text.trim();
      if ((typed === "" && clickedAway) || (typed !== "" && Number(typed) === price)) {
        close();
        return;
      }
      const problem = priceError(typed, allowZero) ?? (await onSave(Number(typed)));
      if (problem === null) {
        close();
        return;
      }
      toast.show(problem, { tone: "error" });
      setFailed(true);
      if (clickedAway) close();
    });
  }

  return (
    <NumberInput
      autoFocus
      autoComplete="off"
      aria-label={`New selling price of ${itemName}`}
      value={text}
      readOnly={busy}
      aria-busy={busy || undefined}
      aria-invalid={failed ? true : undefined}
      style={{
        ...textStyle("data"),
        ...PRICE_BOX,
        paddingInline: spacing[3],
        opacity: busy ? 0.6 : 1,
      }}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(typed) => {
        setText(typed);
        setFailed(false);
      }}
      onBlur={() => void finish(true)}
      // The row opens the edit form on click and on Enter; typing a price must not.
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") {
          event.preventDefault();
          void finish(false);
        } else if (event.key === "Escape" && !busy) {
          close();
        }
      }}
    />
  );
}
