"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { IconButton, Modal, Sheet, textStyle, useScreenSize } from "@zenzoo/ui-web";
import { useEffect, useState } from "react";
import type { DiscountType } from "../sales/sales";
import PosBillBar from "./PosBillBar";
import PosCartPanel from "./PosCartPanel";
import PosCheckout from "./PosCheckout";
import PosNotices from "./PosNotices";
import PosPhoneBar from "./PosPhoneBar";
import PosProductGrid from "./PosProductGrid";
import PosSaleComplete from "./PosSaleComplete";
import { usePosSale } from "./usePosSale";

/**
 * The point of sale, layout 2: the whole catalogue as tiles to tap, narrowed by chips, the cart
 * beside it, and a bar along the bottom with the bill. "Complete sale" opens the customer and
 * payment step, where a bill can be paid one way or split across several. On a phone the tiles take
 * the whole width, and the cart and its bill open from the bar.
 */
export default function PosScreenLayout2() {
  const { colors, spacing } = useTheme();
  const sale = usePosSale();
  const [billValue, setBillValue] = useState("");
  const [billType, setBillType] = useState<DiscountType>("amount");
  const [checkingOut, setCheckingOut] = useState(false);
  const screen = useScreenSize();
  const isMobile = screen === "mobile";
  // Phone only: the cart is open over the tiles.
  const [cartOpen, setCartOpen] = useState(false);

  // Once the sale is saved the receipt takes over, and the next sale starts without a discount.
  useEffect(() => {
    if (sale.finished) setCheckingOut(false);
  }, [sale.finished]);
  useEffect(() => {
    if (sale.lines.length === 0) {
      setCheckingOut(false);
      setBillValue("");
      setBillType("amount");
    }
  }, [sale.lines.length]);

  function checkout() {
    setCartOpen(false);
    setCheckingOut(true);
  }

  const cart = {
    billValue,
    billType,
    lines: sale.lines,
    onLineChange: sale.changeLine,
    onRemove: sale.removeLine,
    onClear: sale.clearLines,
  };
  const billBar = {
    lines: sale.lines,
    billValue,
    billType,
    onBillValueChange: setBillValue,
    onBillTypeChange: setBillType,
    onCheckout: checkout,
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: isMobile ? spacing[4] : spacing[6],
        // Fill the screen, so the bill bar rests at the bottom even when there are few products.
        minHeight: `calc(${screen === "desktop" ? "100vh" : "100dvh"} - 2 * var(--page-padding) - var(--app-top-bar))`,
      }}
    >
      <h1 style={{ ...textStyle("title1"), margin: 0 }}>Point of Sale</h1>

      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            screen === "desktop"
              ? "minmax(0, 1fr) 400px"
              : isMobile
                ? "minmax(0, 1fr)"
                : "minmax(0, 1fr) clamp(320px, 36%, 400px)",
          gap: spacing[6],
          alignItems: "start",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: spacing[3], minWidth: 0 }}>
          <PosNotices
            loadError={sale.loadError}
            changes={sale.changes}
            onDismissChanges={sale.dismissChanges}
          />
          <PosSaleComplete
            sale={sale.finished}
            change={sale.change}
            onDismiss={sale.dismissFinished}
          />
          <PosProductGrid
            units={sale.units}
            loadState={sale.unitsState}
            inCart={sale.inCart}
            onAdd={sale.addToCart}
          />
        </div>

        {isMobile ? null : (
          <div style={{ position: "sticky", top: spacing[6] }}>
            <PosCartPanel {...cart} />
          </div>
        )}
      </div>

      {/* Sticky here, not on the bar: a wrapper only as tall as the bar leaves it no room to stick. */}
      {isMobile ? (
        <div
          style={{
            position: "sticky",
            bottom: 0,
            zIndex: 5,
            margin: "auto calc(-1 * var(--page-padding)) calc(-1 * var(--page-padding))",
          }}
        >
          <PosPhoneBar
            lines={sale.lines}
            billValue={billValue}
            billType={billType}
            onOpenCart={() => setCartOpen(true)}
            onCheckout={checkout}
          />
        </div>
      ) : (
        <div style={{ marginTop: "auto", position: "sticky", bottom: spacing[6], zIndex: 5 }}>
          <PosBillBar {...billBar} />
        </div>
      )}

      <Sheet
        open={isMobile && cartOpen}
        onClose={() => setCartOpen(false)}
        title="Cart"
        footer={sale.lines.length > 0 ? <PosBillBar {...billBar} stacked /> : undefined}
      >
        <PosCartPanel {...cart} plain />
      </Sheet>

      <Modal open={checkingOut} onClose={() => setCheckingOut(false)}>
        <div style={{ width: 480, maxWidth: "100%" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: spacing[5],
            }}
          >
            <div style={{ ...textStyle("title3"), color: colors.ink }}>Complete sale</div>
            <IconButton
              icon="close"
              label="Back to the cart"
              onClick={() => setCheckingOut(false)}
            />
          </div>
          <PosCheckout
            key={sale.saleCount}
            lines={sale.lines}
            customers={sale.customers}
            paymentOptions={sale.paymentOptions}
            onNewCustomer={sale.addCustomer}
            creditBalanceOf={sale.creditBalanceOf}
            dueBalanceOf={sale.dueBalanceOf}
            onComplete={sale.complete}
            bill={{ value: billValue, type: billType }}
          />
        </div>
      </Modal>
    </div>
  );
}
