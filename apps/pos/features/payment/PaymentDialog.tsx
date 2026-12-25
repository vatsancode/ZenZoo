import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { useEffect, useState, type ReactNode } from "react";
import {
  Modal as RNModal,
  Pressable,
  ScrollView,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import BigButton from "../../components/BigButton";
import { useScreen } from "../../components/useScreen";
import { formatRupees } from "../billing/money";
import type { Bill } from "../billing/usePosBills";
import { receiptFromRecord } from "../receipt/buildReceipt";
import type { ReceiptData } from "../receipt/receipt";
import ReceiptPreview from "../receipt/ReceiptPreview";
import { usePrint } from "../receipt/usePrint";
import CustomerPicker from "./CustomerPicker";
import PaymentLineCard from "./PaymentLineCard";
import { WALK_IN_NAME } from "./customers";
import { useCompleteSale } from "./useCompleteSale";
import { usePayment } from "./usePayment";

// How long the "Sale complete" confirmation stays before the till moves on by itself.
const CONFIRMATION_SECONDS = 3;

interface PaymentDialogProps {
  bill: Bill;
  onBack: () => void;
  /** The sale is finished; the till clears this bill. */
  onDone: () => void;
}

interface CompletedSale {
  customerName: string;
  total: number;
  changeGiven: number;
  methods: string[];
  receipt: ReceiptData;
  /** The receipt went to the printer by itself, so the popup can close by itself too. */
  autoPrinted: boolean;
}

export default function PaymentDialog({ bill, onBack, onDone }: PaymentDialogProps) {
  const { colors, spacing, radius } = useTheme();
  // Side by side on a tablet, and on a phone held sideways (where everything is also tighter).
  const { sideBySide: wide, short, phone } = useScreen();
  const payment = usePayment(bill.toPay);
  const sale = useCompleteSale(bill.active.id, bill.lines.length);
  const [done, setDone] = useState<CompletedSale | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(CONFIRMATION_SECONDS);

  const receiptPrint = usePrint();

  // Once the sale is complete: print by itself if the till is set to, and only then count down and
  // close the popup on its own. Otherwise it stays, so the cashier can read the receipt and print it.
  useEffect(() => {
    if (!done) return;
    if (done.autoPrinted) void receiptPrint.print(done.receipt);
    if (!done.autoPrinted) return;
    setSecondsLeft(CONFIRMATION_SECONDS);
    const tick = setInterval(() => setSecondsLeft((left) => Math.max(left - 1, 0)), 1000);
    const close = setTimeout(onDone, CONFIRMATION_SECONDS * 1000);
    return () => {
      clearInterval(tick);
      clearTimeout(close);
    };
  }, [done]);

  const lastMethodChosen = (payment.pay[payment.pay.length - 1]?.method ?? "") !== "";
  const cannotComplete =
    payment.missing !== null || bill.needsReview || sale.blocked !== null || !sale.ready;

  async function handleComplete() {
    // The catalogue can change while the popup is open: never complete a bill that needs checking.
    if (cannotComplete || sale.saving) return;
    const saved = await sale.complete({
      lines: bill.lines.map(({ itemId, variantId, name, quantity, unitPrice, note }) => ({
        itemId,
        variantId,
        name,
        quantity,
        unitPrice,
        note,
      })),
      priced: bill.priced,
      discountText: bill.discountText,
      discountKind: bill.discountKind,
      customer: payment.customer
        ? { id: payment.customer.id, name: payment.customer.name }
        : null,
      payments: payment.records(),
    });
    if (!saved) return;
    setDone({
      customerName: saved.customer?.name ?? WALK_IN_NAME,
      total: saved.total,
      changeGiven: saved.change,
      methods: saved.payments.map((p) => `${p.name} ${formatRupees(p.amount)}`),
      receipt: receiptFromRecord(saved),
      autoPrinted: receiptPrint.settings.autoPrint && receiptPrint.settings.configured,
    });
  }

  if (done) {
    const receiptLines = receiptPrint.linesFor(done.receipt);
    const confirmation = (
      <View style={{ gap: short ? spacing[3] : spacing[6] }}>
        <Text style={[textStyle("body"), { color: colors.inkMuted }]}>
          {done.customerName}
          {done.methods.length ? ` · ${done.methods.join(" + ")}` : ""}
        </Text>

        <View
          style={{
            gap: short ? spacing[2] : spacing[4],
            padding: short ? spacing[4] : spacing[6],
            borderRadius: radius.md,
            backgroundColor: colors.surfaceSunken,
          }}
        >
          <SummaryRow label="Paid now" value={formatRupees(done.total)} strong />
          {done.changeGiven > 0 ? (
            <SummaryRow
              label="Change given back"
              value={formatRupees(done.changeGiven)}
              color={colors.success}
              strong
            />
          ) : null}
        </View>

        <View style={{ gap: spacing[3] }}>
          <BigButton
            label="Print receipt"
            variant="secondary"
            loading={receiptPrint.printing}
            onPress={() => void receiptPrint.print(done.receipt)}
          />
          <BigButton label="New bill" onPress={onDone} />
          {done.autoPrinted ? (
            <Text style={[textStyle("callout"), { color: colors.inkMuted, textAlign: "center" }]}>
              Closing in {secondsLeft}s
            </Text>
          ) : null}
        </View>
      </View>
    );

    return (
      <DialogShell title="Sale complete" closeLabel="Close" onClose={onDone}>
        {wide ? (
          <View
            style={{
              flex: 1,
              minHeight: 0,
              flexDirection: "row",
              gap: short ? spacing[5] : spacing[8],
              padding: short ? spacing[4] : spacing[6],
            }}
          >
            <ScrollView
              style={{ flex: 1 }}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}
            >
              {confirmation}
            </ScrollView>
            <ScrollView
              style={{ flex: 1 }}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingVertical: spacing[2] }}
            >
              <ReceiptPreview lines={receiptLines} columns={receiptPrint.columns} areaColumns={receiptPrint.areaColumns} />
            </ScrollView>
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ padding: spacing[5], gap: spacing[6] }}
          >
            {confirmation}
            <ReceiptPreview lines={receiptLines} columns={receiptPrint.columns} areaColumns={receiptPrint.areaColumns} />
          </ScrollView>
        )}
      </DialogShell>
    );
  }

  const itemRows = bill.lines.map((line, index) => (
    <View
      key={line.id}
      style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing[3] }}
    >
      <Text style={[textStyle("body"), { color: colors.ink, flex: 1 }]}>
        {line.quantity} x {line.name}
      </Text>
      <Text style={[textStyle("body"), { color: colors.ink }]}>
        {formatRupees(bill.priced.lines[index]?.gross ?? 0)}
      </Text>
    </View>
  ));

  // On a wide popup only this list scrolls; the totals under it stay in view.
  const summary = (
    <View style={{ flex: wide ? 1 : undefined, minHeight: 0, gap: spacing[3] }}>
      {/* A short screen names the bill in the popup's title instead. */}
      {short ? null : (
        <Text style={[textStyle("title2"), { color: colors.ink }]}>{bill.label}</Text>
      )}

      <View
        style={{
          flex: wide ? 1 : undefined,
          minHeight: 0,
          gap: short ? spacing[2] : spacing[3],
          padding: short ? spacing[3] : spacing[5],
          borderRadius: radius.md,
          backgroundColor: colors.surfaceSunken,
        }}
      >
        {wide ? (
          <ScrollView
            style={{ flex: 1 }}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing[3] }}
          >
            {itemRows}
          </ScrollView>
        ) : (
          itemRows
        )}

        <View style={{ height: 1, backgroundColor: colors.inkFaint, opacity: 0.3 }} />

        <SummaryRow label="Subtotal" value={formatRupees(bill.priced.subtotal)} />
        {bill.priced.lineDiscounts + bill.priced.billDiscount > 0 ? (
          <SummaryRow
            label="Discount"
            value={`-${formatRupees(bill.priced.lineDiscounts + bill.priced.billDiscount)}`}
          />
        ) : null}
        <SummaryRow label="To pay" value={formatRupees(bill.toPay)} strong />
      </View>
    </View>
  );

  const formTop = (
    // A phone puts the payment method, which every sale needs, above the optional customer.
    <View
      style={{
        flexDirection: short || phone ? "column-reverse" : "column",
        gap: short ? spacing[3] : spacing[4],
      }}
    >
      <View style={{ gap: spacing[2] }}>
        {short ? null : (
          <Text style={[textStyle("caption"), { color: colors.inkMuted }]}>CUSTOMER</Text>
        )}
        <CustomerPicker customer={payment.customer} onPick={payment.pickCustomer} />
        {payment.removedName ? (
          <Text style={[textStyle("callout"), { color: colors.warning }]}>
            {payment.removedName} is no longer a customer. Choose again.
          </Text>
        ) : null}
      </View>

      <View style={{ gap: spacing[2] }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={[textStyle("caption"), { color: colors.inkMuted }]}>
            {payment.pay.length > 1 ? "PAYMENTS" : "PAYMENT"}
          </Text>
          {bill.toPay === 0 ? null : (
            <Pressable
              onPress={payment.pay.length > 1 ? payment.endSplit : payment.startSplit}
              accessibilityRole="button"
              accessibilityLabel={
                payment.pay.length > 1 ? "Pay with a single method" : "Split payment"
              }
              hitSlop={8}
              style={({ pressed }) => ({
                minHeight: 40,
                justifyContent: "center",
                paddingHorizontal: spacing[3],
                borderRadius: radius.md,
                backgroundColor: colors.surfaceSunken,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text style={[textStyle("callout"), { color: colors.accent, fontWeight: "700" }]}>
                {payment.pay.length > 1 ? "Single payment" : "Split payment"}
              </Text>
            </Pressable>
          )}
        </View>
        {payment.removedMethod ? (
          <Text style={[textStyle("callout"), { color: colors.warning }]}>
            {payment.removedMethod} is no longer available. Choose again.
          </Text>
        ) : null}
        {payment.methodsNote && bill.toPay > 0 ? (
          <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
            {payment.methodsNote}
          </Text>
        ) : null}
        {(
          <>
            {payment.pay.map((_, index) => (
              <PaymentLineCard key={index} index={index} payment={payment} />
            ))}
            {payment.remaining > 0 && lastMethodChosen ? (
              <Pressable
                onPress={payment.addLine}
                accessibilityRole="button"
                style={{
                  height: 56,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: radius.md,
                  borderWidth: 2,
                  borderStyle: "dashed",
                  borderColor: colors.inkFaint,
                }}
              >
                <Text style={[textStyle("body"), { color: colors.inkMuted, fontWeight: "600" }]}>
                  + Add another payment &middot; {formatRupees(payment.remaining)} left
                </Text>
              </Pressable>
            ) : null}
          </>
        )}
      </View>
    </View>
  );

  const formBottom = (
    <View style={{ gap: spacing[2] }}>
      <View style={{ gap: spacing[2] }}>
        <BigButton
          label={`Complete sale · ${formatRupees(bill.toPay)}`}
          loading={sale.saving}
          disabled={cannotComplete}
          onPress={handleComplete}
        />
        <Text
          style={[
            textStyle("callout"),
            { color: colors.inkMuted, textAlign: "center", minHeight: wide && !short ? 22 : 0 },
          ]}
        >
          {bill.needsReview
            ? "An item changed. Close and check the bill."
            : (sale.blocked ?? payment.missing ?? sale.error ?? "")}
        </Text>
      </View>
    </View>
  );

  // Side by side: the button stays pinned under the payment details. At normal tablet height
  // everything fits; on a short screen the details scroll above the button.
  const form = wide ? (
    <View style={{ flex: 1, minHeight: 0, gap: spacing[3] }}>
      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={short}
        keyboardShouldPersistTaps="handled"
      >
        {formTop}
      </ScrollView>
      {formBottom}
    </View>
  ) : (
    formTop
  );

  // Closing is ignored while the sale is being saved.
  return (
    <DialogShell
      title={short ? `Payment · ${bill.label}` : "Payment"}
      closeLabel="Close"
      onClose={() => {
        if (!sale.saving) onBack();
      }}
    >
      {wide ? (
        <View
          style={{
            flex: 1,
            minHeight: 0,
            flexDirection: "row",
            gap: short ? spacing[5] : spacing[8],
            padding: short ? spacing[3] : spacing[6],
          }}
        >
          {summary}
          {form}
        </View>
      ) : (
        <View style={{ flex: 1, minHeight: 0 }}>
          <ScrollView
            style={{ flex: 1 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: spacing[5], gap: spacing[5] }}
          >
            {summary}
            {form}
          </ScrollView>
          {/* Pinned, so completing the sale never needs a scroll. */}
          <View
            style={{
              paddingHorizontal: spacing[5],
              paddingVertical: spacing[3],
              borderTopWidth: 1,
              borderTopColor: colors.inkFaint,
            }}
          >
            {formBottom}
          </View>
        </View>
      )}
    </DialogShell>
  );
}

/**
 * The popup frame. Its backdrop does not close it, so a stray tap beside it can't throw away
 * a half-entered payment; only Close (or the Android back key) does.
 */
function DialogShell({
  title,
  closeLabel,
  onClose,
  children,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { colors, spacing, radius, elevation } = useTheme();
  const { height, wide, short, insets } = useScreen();
  const inset = short ? spacing[2] : wide ? spacing[6] : spacing[3];
  const frame: ViewStyle = {
    width: "100%",
    maxWidth: 1040,
    // A fixed height, so the popup never grows or shrinks as the payment changes.
    height: Math.min(height - inset * 2, 780),
    // Shrinks to what is left when an on-screen keyboard takes part of the screen.
    maxHeight: "100%",
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.surfaceRaised,
    ...elevation.lg.native,
  };

  return (
    <RNModal visible transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingTop: inset + insets.top,
          paddingBottom: inset + insets.bottom,
          paddingLeft: inset + insets.left,
          paddingRight: inset + insets.right,
          backgroundColor: "rgba(0, 0, 0, 0.4)",
        }}
      >
        <View style={frame}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: short ? spacing[4] : spacing[6],
              paddingVertical: short ? spacing[2] : spacing[4],
              borderBottomWidth: 1,
              borderBottomColor: colors.inkFaint,
            }}
          >
            <Text style={[textStyle(short ? "title3" : "title2"), { color: colors.ink }]}>{title}</Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              style={({ pressed }) => ({
                minHeight: short ? 40 : 48,
                paddingHorizontal: spacing[5],
                borderRadius: radius.md,
                justifyContent: "center",
                backgroundColor: colors.surfaceSunken,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>
                {closeLabel}
              </Text>
            </Pressable>
          </View>
          <View style={{ flex: 1, minHeight: 0 }}>{children}</View>
        </View>
      </View>
    </RNModal>
  );
}

function SummaryRow({
  label,
  value,
  strong,
  color,
}: {
  label: string;
  value: string;
  strong?: boolean;
  color?: string;
}) {
  const { colors } = useTheme();
  const style = strong ? textStyle("title3") : textStyle("body");
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
      <Text style={[style, { color: strong ? colors.ink : colors.inkMuted }]}>{label}</Text>
      <Text style={[style, { color: color ?? colors.ink, fontWeight: strong ? "700" : "500" }]}>
        {value}
      </Text>
    </View>
  );
}
