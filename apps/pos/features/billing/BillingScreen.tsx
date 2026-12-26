import { useTheme } from "@zenzoo/design-tokens";
import { textStyle, useToast } from "@zenzoo/ui-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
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
import ServingPanel from "../kitchen/ServingPanel";
import { syncKitchen } from "../../services/kitchen/kitchenSync";
import { billsToServe, withoutCancelled } from "../kitchen/kitchenView";
import { kitchenState, loadKitchen, onKitchenProblem } from "../../services/kitchen/kitchenStore";
import { loadSavedBills, type SavedBills } from "./savedBills";
import { billLabel, type PosBill } from "./bill";
import { giveBillBack, sendBillToCounter } from "../../services/table-bills/tableBillActions";
import { onTableBillEvent } from "../../services/table-bills/tableBillStore";
import { MAX_SALE_LINES } from "../sales/saleRecord";
import SentBillPanel from "../table-bills/SentBillPanel";
import { savedBill, toCounter, toTable } from "../table-bills/tableBill";
import ToPayList from "../table-bills/ToPayList";
import { useTableBills } from "../table-bills/useTableBills";
import { useNewBillCue } from "./useNewBillCue";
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
    // Now rather than within the minute: this till may have been paired a moment ago.
    void syncKitchen();
    let storeId = "";
    getPairedTill()
      .then((till) => {
        storeId = till?.storeId ?? "";
        // Before the bills: a line the kitchen has must never show as one it hasn't.
        return loadKitchen();
      })
      .then(() => loadSavedBills(storeId))
      .then((bills) => {
        setSaved({ ...bills, bills: withoutCancelled(bills.bills, kitchenState().orders) });
      })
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
  // The bill being paid. Not just "paying": a table's bill can leave this till at any time.
  const [payingId, setPayingId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const paying = payingId !== null && payingId === bill.active.id;
  const tables = useTableBills();
  const [toPayOpen, setToPayOpen] = useState(false);
  // A bill is on its way to the counter, or back to its table: nothing on it may change any more.
  const [moving, setMoving] = useState(false);
  // A paid or sent bill being looked at instead of the active one; gone once it is dealt with.
  const [servingId, setServingId] = useState<string | null>(null);
  const toServe = billsToServe(bill.kitchen.orders, [
    ...bill.bills.map((open) => open.id),
    ...tables.sent.map((sent) => sent.id),
  ]);
  const serving = toServe.find((paid) => paid.billId === servingId);
  const sent = tables.sent.find((one) => one.id === servingId);
  /** A bill nothing can be added to is on screen. */
  const viewingId = serving?.billId ?? sent?.id;
  const [cameraOpen, setCameraOpen] = useState(false);
  const scan = useScan(addItem);
  const { pulse, cue } = useNewBillCue();

  // The PIN was changed: asked for once no open bill is left, so nobody waits at the counter for it.
  const askNow = till.pinNeeded && !paying && bill.bills.every((open) => open.lines.length === 0);
  useFocusEffect(
    useCallback(() => {
      if (!askNow) return;
      signOutForNewPin();
      router.replace("/sign-in");
    }, [askNow, router]),
  );

  const servingGone = servingId !== null && !serving && !sent;
  useEffect(() => {
    if (!servingGone) return;
    setServingId(null);
    setCartOpen(false);
  }, [servingGone]);

  useEffect(() => onKitchenProblem((message) => toast.show(message, { tone: "error" })), [toast]);

  const current = useRef(bill);
  current.current = bill;
  useEffect(
    () =>
      onTableBillEvent((event) => {
        if (event.kind === "arrived") {
          const [first, ...more] = event.names;
          toast.show(
            more.length > 0
              ? `${first} and ${more.length} more are ready to pay.`
              : `${first} is ready to pay.`,
          );
        } else if (event.kind === "refused") {
          current.current.adopt(savedBill(event.payload));
          toast.show(event.message, { tone: "error" });
        } else if (event.kind === "lost") {
          current.current.finishBill(...event.ids);
          toast.show("A table's bill is no longer open on this till. Look under To pay.", {
            tone: "error",
          });
        } else {
          toast.show(`${event.name} was ${event.outcome} at the counter.`);
        }
      }),
    [toast],
  );

  function sayWhyNot() {
    if (till.noNewBills) toast.show(till.noNewBills, { tone: "error" });
  }

  function addItem(item: MenuItem, variant?: MenuVariant): boolean {
    if (serving) {
      // Not onto whichever bill was open before it: that may be another table's.
      toast.show(`${serving.name} is already paid. Open a bill first.`, { tone: "error" });
      return false;
    }
    if (sent) {
      const name = billLabel(savedBill(sent.payload));
      const how =
        sent.status === "open"
          ? `${name} is being charged. Ask the counter to send it back.`
          : sent.status === "waiting"
            ? `${name} went to the counter. Take it back to add to it.`
            : `${name} was sent back. Tap Open bill to add to it.`;
      toast.show(how, { tone: "error" });
      return false;
    }
    if (moving) return false;
    const allowed = bill.add(item, variant);
    if (!allowed) sayWhyNot();
    return allowed;
  }

  function quantityInCart(itemId: string, variantId?: string) {
    if (viewingId) return 0;
    return bill.lines
      .filter((line) => line.itemId === itemId && (!variantId || line.variantId === variantId))
      .reduce((sum, line) => sum + line.quantity, 0);
  }

  function handleCharge() {
    if (bill.lines.length === 0) return;
    bill.tellNewName();
    if (tables.table) void sendToCounter(bill.active.id);
    else setPayingId(bill.active.id);
  }

  async function sendToCounter(billId: string) {
    // As it is now: a dish may have been added while the others were sent to the kitchen.
    const leaving = current.current.bills.find((open) => open.id === billId);
    if (moving || !leaving) return;
    if (leaving.lines.length > MAX_SALE_LINES) {
      toast.show("Split this into two bills.", { tone: "error" });
      return;
    }
    setMoving(true);
    const { send, payload } = toCounter(leaving);
    const result = await sendBillToCounter(send, payload);
    setMoving(false);
    if (!result.ok) {
      toast.show(result.error, { tone: "error" });
      return;
    }
    current.current.finishBill(leaving.id);
    setCartOpen(false);
    toast.show(`${send.name} is going to the counter.`);
  }

  async function handleSendBack() {
    const leaving = bill.active;
    if (!leaving.table || moving) return;
    setMoving(true);
    const result = await giveBillBack(toTable(leaving));
    setMoving(false);
    if (!result.ok) {
      toast.show(result.error, { tone: "error" });
      return;
    }
    current.current.finishBill(leaving.id);
    setCartOpen(false);
    toast.show(`${billLabel(leaving)} is going back to ${leaving.table.tablet}.`);
  }

  /** A bill that is on this tablet now: from a table, or back from the counter. */
  function showBill(opened: PosBill) {
    setServingId(null);
    setToPayOpen(false);
    current.current.adopt(opened);
    setCartOpen(true);
  }

  function handlePaid() {
    bill.finishBill(bill.active.id);
    setPayingId(null);
    setCartOpen(false);
  }

  function handleNewBill() {
    sayWhyNot();
    setServingId(null);
    const shownId = viewingId ?? bill.active.id;
    const empty = bill.newBill();
    setCartOpen(false);
    if (!empty) return;
    const name = billLabel(empty);
    cue(
      empty.id,
      empty.id === shownId
        ? `${name} is already empty. Add items to start.`
        : `Switched to ${name}, it's still empty.`,
    );
  }

  function handleOpenQrOrder(orderId: string) {
    if (till.noNewBills) {
      sayWhyNot();
      return;
    }
    setServingId(null);
    bill.openQrOrder(orderId);
    setCartOpen(true);
  }

  const openQrIds = bill.bills.flatMap((b) => (b.qrOrderId ? [b.qrOrderId] : []));
  const newQrOrders = bill.qrOrders.filter((order) => !openQrIds.includes(order.id));

  const left = (
    <View style={{ flex: 1 }}>
      <OrderChips
        bills={bill.bills}
        sent={tables.sent}
        onToPay={() => setToPayOpen(true)}
        activeId={viewingId ?? bill.active.id}
        serving={toServe}
        onServing={(id) => {
          setServingId(id);
          setCartOpen(true);
        }}
        newQrOrders={newQrOrders}
        pulse={pulse}
        onNew={handleNewBill}
        onMenu={() => setMenuOpen(true)}
        onSwitch={(id) => {
          setServingId(null);
          bill.switchBill(id);
        }}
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
    <PaymentDialog bill={bill} onBack={() => setPayingId(null)} onDone={handlePaid} />
  ) : toPayOpen ? (
    <ToPayList
      bills={tables.toPay}
      stuck={bill.kitchen.stuck}
      onOpened={showBill}
      onClose={() => setToPayOpen(false)}
    />
  ) : null;

  const panel = serving ? (
    <ServingPanel bill={serving} stuck={bill.kitchen.stuck} />
  ) : sent ? (
    <SentBillPanel
      key={sent.id}
      sent={sent}
      orders={bill.kitchen.orders.filter((order) => order.billId === sent.id)}
      stuck={bill.kitchen.stuck}
      onBack={showBill}
    />
  ) : (
    <CartPanel
      bill={bill}
      onCharge={handleCharge}
      busy={moving}
      onSendBack={() => void handleSendBack()}
    />
  );

  if (sideBySide) {
    return (
      <View style={{ flex: 1, flexDirection: "row", backgroundColor: colors.surfaceCanvas }}>
        {left}
        <View style={{ width: cartWidth, borderLeftWidth: 1, borderLeftColor: colors.inkFaint }}>
          {panel}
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
        {panel}
        {dialog}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceCanvas }}>
      {left}
      {bill.itemCount > 0 && !viewingId ? (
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
