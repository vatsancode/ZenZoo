import { useTheme } from "@zenzoo/design-tokens";
import { textStyle, useToast } from "@zenzoo/ui-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import SideMenu from "../../components/SideMenu";
import { useScreen } from "../../components/useScreen";
import { getPairedTill } from "../../services/api/deviceSession";
import CameraScanner from "./CameraScanner";
import CartPanel from "./CartPanel";
import MenuPanel from "./MenuPanel";
import OrderChips from "./OrderChips";
import type { MenuItem, MenuVariant } from "./menu";
import { formatRupees } from "./money";
import PaymentDialog from "../payment/PaymentDialog";
import { signOutForNewPin } from "../staff-sign-in/staffService";
import TillNotice from "../till-status/TillNotice";
import { useTillStatus } from "../till-status/useTillStatus";
import { loadSavedBills, type SavedBills } from "./savedBills";
import { usePosBills } from "./usePosBills";
import { useScan } from "./useScan";

// Menu and cart side by side on tablets, and on a phone held sideways; menu with a cart bar on a
// phone held upright.
const CART_WIDTH = 420;
const MIN_CART_WIDTH = 300;

/** Opens with the bills left open on this till, once they have been read from the tablet. */
export default function BillingScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const [saved, setSaved] = useState<SavedBills | null>(null);

  useEffect(() => {
    let storeId = "";
    getPairedTill()
      .then((till) => {
        storeId = till?.storeId ?? "";
        return loadSavedBills(storeId);
      })
      .then(setSaved)
      .catch((error) => {
        // Selling goes on. The bills stay on the tablet and are read again next time.
        console.error("[billing] could not read the open bills:", error);
        toast.show("Open bills could not be loaded. Restart the app to try again.", {
          tone: "error",
        });
        setSaved({ storeId, bills: [], activeId: null });
      });
  }, []);

  if (!saved) return <View style={{ flex: 1, backgroundColor: colors.surfaceCanvas }} />;
  return <BillingTill saved={saved} />;
}

function BillingTill({ saved }: { saved: SavedBills }) {
  const { colors, spacing, radius } = useTheme();
  const { width, short, sideBySide } = useScreen();
  // A sideways phone gives the cart a smaller share, so the menu keeps room for its tiles.
  const cartWidth = short
    ? Math.max(MIN_CART_WIDTH, Math.min(CART_WIDTH, Math.round(width * 0.4)))
    : CART_WIDTH;
  const router = useRouter();
  const toast = useToast();
  const till = useTillStatus();
  const bill = usePosBills(
    saved,
    () => toast.show("Open bills are not being saved on this tablet.", { tone: "error" }),
    till.noNewBills !== null,
  );
  const [cartOpen, setCartOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const scan = useScan(addItem);

  // The PIN was changed: asked for once no open bill is left, so nobody waits at the counter for it.
  const askNow = till.pinNeeded && !paying && bill.bills.every((open) => open.lines.length === 0);
  useFocusEffect(
    useCallback(() => {
      if (!askNow) return;
      signOutForNewPin();
      router.replace("/sign-in");
    }, [askNow, router]),
  );

  function sayWhyNot() {
    if (till.noNewBills) toast.show(till.noNewBills, { tone: "error" });
  }

  function addItem(item: MenuItem, variant?: MenuVariant): boolean {
    const allowed = bill.add(item, variant);
    if (!allowed) sayWhyNot();
    return allowed;
  }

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
    sayWhyNot();
    bill.newBill();
    setCartOpen(false);
  }

  function handleOpenQrOrder(orderId: string) {
    if (till.noNewBills) {
      sayWhyNot();
      return;
    }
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
      {till.notice ? (
        <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[3] }}>
          <TillNotice />
        </View>
      ) : null}
      <MenuPanel
        width={sideBySide ? width - cartWidth : width}
        quantityInCart={quantityInCart}
        onAdd={addItem}
        onCode={(code) => scan(code, { quiet: true })}
        onCamera={() => setCameraOpen(true)}
      />
      <SideMenu open={menuOpen} onClose={() => setMenuOpen(false)} current="billing" />
      <CameraScanner
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCode={(code) => scan(code, { fromCamera: true })}
        onScannerCode={(code) => scan(code)}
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
            {bill.label} &middot; {bill.itemCount} {bill.itemCount === 1 ? "item" : "items"}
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
