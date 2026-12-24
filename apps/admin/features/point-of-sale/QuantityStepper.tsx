"use client";

import { useState } from "react";
import { useTheme } from "@zenzoo/design-tokens";
import { textStyle, useScreenSize } from "@zenzoo/ui-web";
import { addQuantities, subtractQuantity } from "@zenzoo/pricing";
import type { CartLine } from "../sales/sales";
import { wholeNumbersOnly } from "../../lib/unitRules";

interface QuantityStepperProps {
  line: CartLine;
  onChange: (patch: Partial<CartLine>) => void;
  /** Called when "−" is pressed on the last one. */
  onRemove: () => void;
}

/** − 2 + for one cart line. Weighed or measured items take a typed count. Decimals are off for now. */
export default function QuantityStepper({ line, onChange, onRemove }: QuantityStepperProps) {
  const { colors, radius, spacing } = useTheme();
  // Set when a decimal point is typed. What follows it is ignored, so 1.5 can't turn into 15.
  const [refused, setRefused] = useState(false);

  // Bigger under a finger than under a mouse.
  const buttonSize = useScreenSize() === "desktop" ? 32 : 40;

  const stepButton = (text: string, aria: string, onClick: () => void, disabled = false) => (
    <button
      type="button"
      aria-label={aria}
      disabled={disabled}
      onClick={onClick}
      style={{
        ...textStyle("bodyMedium"),
        width: buttonSize,
        height: buttonSize,
        border: "none",
        borderRadius: radius.full,
        background: "transparent",
        color: disabled ? colors.inkFaint : colors.inkMuted,
        cursor: disabled ? "not-allowed" : "pointer",
      }}
    >
      {text}
    </button>
  );

  const stepper = (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        width: "max-content",
        padding: spacing[1],
        border: `1px solid ${colors.border}`,
        borderRadius: radius.full,
      }}
    >
      {stepButton("−", `Decrease ${line.name}`, () =>
        line.quantity <= 1
          ? onRemove()
          : onChange({ quantity: subtractQuantity(line.quantity, 1), quantityValue: undefined }),
      )}
      {wholeNumbersOnly(line.unit) ? (
        <span style={{ ...textStyle("data"), width: 32, textAlign: "center", color: colors.ink }}>
          {line.quantity}
        </span>
      ) : (
        // Weighed or measured: the amount is typed (500 g), in whole numbers only for now.
        <input
          inputMode="numeric"
          autoComplete="off"
          aria-label={`Quantity of ${line.name} in ${line.unit}`}
          value={line.quantityValue ?? String(line.quantity)}
          aria-invalid={line.quantity <= 0 || line.quantity > line.stock ? true : undefined}
          onChange={(event) => {
            const typed = event.target.value;
            if (!/^\d*$/.test(typed)) {
              setRefused(true);
              return;
            }
            const shown = line.quantityValue ?? String(line.quantity);
            if (refused && typed.length > shown.length) return;
            setRefused(false);
            onChange({ quantityValue: typed, quantity: typed === "" ? 0 : Number(typed) });
          }}
          onBlur={() => setRefused(false)}
          style={{
            ...textStyle("data"),
            width: 48,
            textAlign: "center",
            color: colors.ink,
            background: "transparent",
            border: "none",
            outline: "none",
          }}
        />
      )}
      {stepButton(
        "+",
        `Increase ${line.name}`,
        () => onChange({ quantity: addQuantities(line.quantity, 1), quantityValue: undefined }),
        addQuantities(line.quantity, 1) > line.stock,
      )}
    </div>
  );

  return (
    <div>
      {stepper}
      {refused ? (
        <div
          role="alert"
          style={{ ...textStyle("footnote"), color: colors.danger, marginTop: spacing[1] }}
        >
          Whole numbers only
        </div>
      ) : null}
    </div>
  );
}
