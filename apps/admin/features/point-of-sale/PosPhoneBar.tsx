"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, Icon, textStyle } from "@zenzoo/ui-web";
import { formatPrice } from "../../lib/stock-display";
import { cartTotals, type CartLine, type DiscountType } from "../sales/sales";

interface PosPhoneBarProps {
  lines: CartLine[];
  billValue: string;
  billType: DiscountType;
  onOpenCart: () => void;
  /** Opens the customer and payment step. */
  onCheckout: () => void;
}

/** Layout 2 on a phone: the cart's count and total along the bottom, which open the cart. */
export default function PosPhoneBar({
  lines,
  billValue,
  billType,
  onOpenCart,
  onCheckout,
}: PosPhoneBarProps) {
  const { colors, spacing } = useTheme();
  const { total } = cartTotals(lines, billValue, billType);
  const hasLines = lines.length > 0;
  // The price box is in the cart, out of sight here, so say why the sale can't be completed yet.
  const unpriced = lines.find((line) => line.customPrice && line.unitPrice <= 0);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: spacing[3],
        padding: `${spacing[3]}px var(--page-padding)`,
        borderTop: `1px solid ${colors.border}`,
        backgroundColor: colors.surfaceRaised,
      }}
    >
      <button
        type="button"
        aria-label="Open the cart"
        onClick={onOpenCart}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 44,
          padding: 0,
          border: "none",
          background: "none",
          color: colors.ink,
          textAlign: "left",
          cursor: "pointer",
        }}
      >
        <span
          style={{
            ...textStyle("footnote"),
            display: "flex",
            alignItems: "center",
            gap: spacing[1],
            color: unpriced ? colors.warning : colors.inkMuted,
          }}
        >
          {unpriced
            ? "Enter a price"
            : hasLines
              ? `${lines.length} ${lines.length === 1 ? "item" : "items"}`
              : "Cart is empty"}
          <Icon name="chevronUp" size={16} />
        </span>
        <span style={{ ...textStyle("title3"), display: "block" }}>{formatPrice(total)}</span>
      </button>
      <Button
        type="button"
        variant="primary"
        disabled={!hasLines || unpriced !== undefined}
        onClick={onCheckout}
      >
        Complete sale
      </Button>
    </div>
  );
}
