import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import SideMenu from "../../components/SideMenu";
import { useScreen } from "../../components/useScreen";
import CameraScanner from "./CameraScanner";
import CartPanel from "./CartPanel";
import MenuPanel from "./MenuPanel";
import OrderChips from "./OrderChips";
import { formatRupees } from "./money";
import PaymentDialog from "../payment/PaymentDialog";
import ScanCatcher from "./ScanCatcher";
import { usePosBills } from "./usePosBills";
import { useScan } from "./useScan";

// Menu and cart side by side on tablets, and on a phone held sideways; menu with a cart bar on a
// phone held upright.
const CART_WIDTH = 420;
const MIN_CART_WIDTH = 300;

export default function BillingScreen() {
  const { colors, spacing, radius } = useTheme();
  const { width, short, sideBySide } = useScreen();
  // A sideways phone gives the cart a smaller share, so the menu keeps room for its tiles.
  const cartWidth = short
    ? Math.max(MIN_CART_WIDTH, Math.min(CART_WIDTH, Math.round(width * 0.4)))
    : CART_WIDTH;
  const bill = usePosBills();
  const [cartOpen, setCartOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const scan = useScan(bill.add);

  function quantityInCart(itemId: string, variantId?: string) {
    return bill.lines
      .filter((line) => line.itemId === itemId && (!variantId || line.variantId === variantId))
      .reduce((sum, line) => sum + line.quantity, 0);
  }

  function handleCharge() {
    if (bill.lines.length > 0) setPaying(true);
  }

  function handlePaid() {
    bill.finishBill(bill.active.id);
    setPaying(false);
    setCartOpen(false);
  }

  function handleNewBill() {
    bill.newBill();
    setCartOpen(false);
  }

  function handleOpenQrOrder(orderId: string) {
    bill.openQrOrder(orderId);
    setCartOpen(true);
  }

  const openQrIds = bill.bills.flatMap((b) => (b.qrOrderId ? [b.qrOrderId] : []));
  const newQrOrders = bill.qrOrders.filter((order) => !openQrIds.includes(order.id));

  const left = (
    <View style={{ flex: 1 }}>
      <OrderChips
        bills={bill.bills}
        activeId={bill.active.id}
        newQrOrders={newQrOrders}
        onNew={handleNewBill}
        onMenu={() => setMenuOpen(true)}
        onSwitch={bill.switchBill}
        onOpenQr={handleOpenQrOrder}
      />
      <MenuPanel
        width={sideBySide ? width - cartWidth : width}
        quantityInCart={quantityInCart}
        onAdd={bill.add}
        onCode={(code) => scan(code, { quiet: true })}
        onCamera={() => setCameraOpen(true)}
      />
      <SideMenu open={menuOpen} onClose={() => setMenuOpen(false)} current="billing" />
      <ScanCatcher active={!paying && !menuOpen && !cameraOpen} onScan={(code) => scan(code)} />
      <CameraScanner
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCode={(code) => scan(code, { fromCamera: true })}
      />
    </View>
  );

  // Payment opens as a popup over the till, so the bill stays visible behind it.
  const dialog = paying ? (
    <PaymentDialog bill={bill} onBack={() => setPaying(false)} onDone={handlePaid} />
  ) : null;

  if (sideBySide) {
    return (
      <View style={{ flex: 1, flexDirection: "row", backgroundColor: colors.surfaceCanvas }}>
        {left}
        <View style={{ width: cartWidth, borderLeftWidth: 1, borderLeftColor: colors.inkFaint }}>
          <CartPanel bill={bill} onCharge={handleCharge} />
        </View>
        {dialog}
      </View>
    );
  }

  if (cartOpen) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.surfaceRaised }}>
        <Pressable
          onPress={() => setCartOpen(false)}
          accessibilityRole="button"
          style={{ padding: spacing[4] }}
        >
          <Text style={[textStyle("callout"), { color: colors.accent, fontWeight: "600" }]}>
            &larr; Back
          </Text>
        </Pressable>
        <CartPanel bill={bill} onCharge={handleCharge} />
        {dialog}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceCanvas }}>
      {left}
      {bill.itemCount > 0 ? (
        <Pressable
          onPress={() => setCartOpen(true)}
          accessibilityRole="button"
          style={{
            margin: spacing[4],
            height: short ? 52 : 72,
            paddingHorizontal: spacing[6],
            borderRadius: radius.md,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: colors.accent,
          }}
        >
          <Text style={[textStyle("title3"), { color: colors.onAccent }]}>
            {bill.active.label} &middot; {bill.itemCount}{" "}
            {bill.itemCount === 1 ? "item" : "items"}
          </Text>
          <Text style={[textStyle("title3"), { color: colors.onAccent }]}>
            {formatRupees(bill.toPay)}
          </Text>
        </Pressable>
      ) : null}
      {dialog}
    </View>
  );
}
