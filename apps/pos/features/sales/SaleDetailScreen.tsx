import { useTheme } from "@zenzoo/design-tokens";
import { Button, Card, Input, Modal, textStyle } from "@zenzoo/ui-native";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import Badge from "../../components/Badge";
import StatTile, { StatRow } from "../../components/StatTile";
import { useToast } from "../../components/Toast";
import { formatRupees } from "../billing/money";
import { receiptFromSale } from "../receipt/buildReceipt";
import ReceiptPanel from "../receipt/ReceiptPanel";
import ReturnPanel from "./ReturnPanel";
import {
  accountLabel,
  canReturnSale,
  formatDate,
  lineNet,
  methodLabel,
  paidNow,
  SALE_STATUS_LABEL,
  saleDiscountTotal,
  salePaymentLabel,
  saleRefundTotal,
  saleStatus,
  saleUnits,
} from "./salesData";
import { addReturn, cancelSale, useSale, type ReturnDraft } from "./salesStore";
import { statusTone } from "./statusTone";

const WIDE_BREAKPOINT = 900;

function Fact({ label, children }: { label: string; children: ReactNode }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flexBasis: "45%", flexGrow: 1, gap: spacing[1] }}>
      <Text style={[textStyle("caption"), { color: colors.inkMuted, fontWeight: "700" }]}>
        {label.toUpperCase()}
      </Text>
      <Text style={[textStyle("body"), { color: colors.ink }]}>{children}</Text>
    </View>
  );
}

function SummaryLine({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
      <Text
        style={[
          textStyle(strong ? "bodyMedium" : "body"),
          { color: strong ? colors.ink : colors.inkMuted },
        ]}
      >
        {label}
      </Text>
      <Text style={[textStyle(strong ? "title3" : "data"), { color: colors.ink }]}>{value}</Text>
    </View>
  );
}

function PaymentRow({
  title,
  detail,
  amount,
  tone,
}: {
  title: string;
  detail: string;
  amount: string;
  tone?: "warning";
}) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing[4] }}>
      <View style={{ flex: 1 }}>
        <Text style={[textStyle("body"), { color: colors.ink }]}>{title}</Text>
        <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>{detail}</Text>
      </View>
      <Text style={[textStyle("data"), { color: tone === "warning" ? colors.warning : colors.ink }]}>
        {amount}
      </Text>
    </View>
  );
}

function CardTitle({ children }: { children: string }) {
  const { colors } = useTheme();
  return <Text style={[textStyle("headline"), { color: colors.ink }]}>{children}</Text>;
}

/** One sale in full: what was sold, the discounts, who bought it and how it was paid. Same flow as the admin's sale page. */
export default function SaleDetailScreen({ saleId }: { saleId: string }) {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;
  const router = useRouter();
  const toast = useToast();
  const sale = useSale(saleId);

  const [returnOpen, setReturnOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");

  const goBack = () => router.navigate("/sales");

  const backButton = (
    <Pressable
      onPress={goBack}
      accessibilityRole="button"
      accessibilityLabel="Back to sales"
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[2],
        minHeight: 56,
        paddingHorizontal: spacing[4],
        borderRadius: radius.md,
        backgroundColor: colors.surfaceSunken,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={[textStyle("title3"), { color: colors.ink }]}>{"‹"}</Text>
      <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "700" }]}>Sales</Text>
    </Pressable>
  );

  if (!sale) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.surfaceCanvas, padding: spacing[4], gap: spacing[5] }}>
        <View style={{ flexDirection: "row" }}>{backButton}</View>
        <Text style={[textStyle("title1"), { color: colors.ink }]}>Sale not found</Text>
        <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
          This sale doesn&apos;t exist on this till.
        </Text>
      </View>
    );
  }

  const returns = [...(sale.returns ?? [])].reverse();
  const refunded = saleRefundTotal(sale);
  const status = saleStatus(sale);
  const discount = saleDiscountTotal(sale);
  const units = saleUnits(sale);
  const hasLineDiscount = sale.lines.some((line) => line.discount > 0);
  const paid = paidNow(sale);
  const canCancel = !sale.voided && (sale.returns ?? []).length === 0;

  function confirmReturn(draft: ReturnDraft) {
    const saved = addReturn(sale!.id, draft);
    setReturnOpen(false);
    if (!saved) return;
    const count = saved.items.reduce((sum, entry) => sum + entry.quantity, 0);
    toast.show(
      `Return ${saved.number} recorded: ${count} ${count === 1 ? "item" : "items"} taken back. ${
        saved.refund.mode === "money"
          ? `${formatRupees(saved.refund.amount)} refunded.`
          : saved.refund.mode === "credit"
            ? `${formatRupees(saved.refund.amount)} added as store credit.`
            : "No refund given."
      }`,
      { tone: "success" },
    );
  }

  function confirmCancel() {
    cancelSale(sale!.id, voidReason);
    setVoidOpen(false);
    toast.show(`Sale ${sale!.number} cancelled.`, { tone: "success" });
  }

  const rule = (
    <View style={{ height: 1, backgroundColor: colors.inkFaint, alignSelf: "stretch" }} />
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceCanvas }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: wide ? spacing[8] : spacing[4], gap: spacing[5] }}
      >
        {/* Header: back, title and actions */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing[4] }}>
          {backButton}
          <View style={{ flex: 1, minWidth: 220, gap: spacing[1] }}>
            <Text style={[textStyle("title1"), { color: colors.ink }]}>Sale {sale.number}</Text>
            <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
              {formatDate(sale.date)} {"·"} {sale.customerName}
            </Text>
          </View>
          <Badge label={SALE_STATUS_LABEL[status]} tone={statusTone(status)} />
          {!sale.voided ? (
            <Button label="Reprint receipt" variant="secondary" onPress={() => setReceiptOpen(true)} />
          ) : null}
          {canReturnSale(sale) ? (
            <Button label="Return items" onPress={() => setReturnOpen(true)} />
          ) : null}
          {canCancel ? (
            <Button
              label="Cancel sale"
              variant="secondary"
              onPress={() => {
                setVoidReason("");
                setVoidOpen(true);
              }}
            />
          ) : null}
        </View>

        {sale.voided ? (
          <View
            style={{
              padding: spacing[4],
              borderRadius: radius.md,
              backgroundColor: colors.surfaceSunken,
            }}
          >
            <Text style={[textStyle("callout"), { color: colors.ink }]}>
              This sale was cancelled{sale.voidReason ? `: ${sale.voidReason}` : ""}. Anything paid or
              put on the customer&apos;s account was reversed. The receipt number stays on record.
            </Text>
          </View>
        ) : null}

        <StatRow>
          <StatTile
            label="Total"
            value={formatRupees(sale.total)}
            hint={`${units} ${units === 1 ? "unit" : "units"}`}
          />
          <StatTile
            label="Discount given"
            value={formatRupees(discount)}
            hint={discount > 0 ? "On items and the bill" : "No discount"}
          />
          {returns.length > 0 ? (
            <StatTile
              label="Returned"
              value={formatRupees(refunded)}
              hint={`${returns.length} return${returns.length === 1 ? "" : "s"}`}
            />
          ) : null}
          <StatTile
            label="Paid by"
            value={salePaymentLabel(sale)}
            hint={
              sale.payments.length === 0
                ? sale.dueAmount
                  ? `${formatRupees(sale.dueAmount)} on account`
                  : "No money taken"
                : `${Array.from(new Set(sale.payments.map((payment) => accountLabel(payment.accountId)))).join(", ")}${
                    sale.creditUsed ? ` + ${formatRupees(sale.creditUsed)} credit` : ""
                  }${sale.dueAmount ? ` · ${formatRupees(sale.dueAmount)} due` : ""}`
            }
          />
        </StatRow>

        {/* Items sold */}
        <Card style={{ gap: spacing[4] }}>
          <CardTitle>Items sold</CardTitle>
          <View>
            {wide ? (
              <View
                style={{
                  flexDirection: "row",
                  gap: spacing[3],
                  paddingBottom: spacing[3],
                  borderBottomWidth: 1,
                  borderBottomColor: colors.inkFaint,
                }}
              >
                {[
                  ["ITEM", 4, "left"],
                  ["QTY", 1.2, "left"],
                  ["PRICE", 1.6, "left"],
                  ...(hasLineDiscount ? [["DISCOUNT", 1.6, "left"]] : []),
                  ["TOTAL", 1.6, "right"],
                ].map(([label, flex, align]) => (
                  <Text
                    key={label as string}
                    style={[
                      textStyle("caption"),
                      {
                        flex: flex as number,
                        color: colors.inkMuted,
                        fontWeight: "700",
                        textAlign: align as "left" | "right",
                      },
                    ]}
                  >
                    {label as string}
                  </Text>
                ))}
              </View>
            ) : null}
            {sale.lines.map((line, index) => (
              <View
                key={line.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing[3],
                  minHeight: 64,
                  paddingVertical: spacing[3],
                  borderTopWidth: index === 0 && wide ? 0 : 1,
                  borderTopColor: colors.inkFaint,
                }}
              >
                <View style={{ flex: 4 }}>
                  <Text style={[textStyle("body"), { color: colors.ink }]}>{line.name}</Text>
                  {!wide ? (
                    <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
                      {line.quantity} × {formatRupees(line.unitPrice)}
                      {line.discount > 0 ? ` · - ${formatRupees(line.discount)}` : ""}
                    </Text>
                  ) : null}
                </View>
                {wide ? (
                  <>
                    <View style={{ flex: 1.2 }}>
                      <Text style={[textStyle("data"), { color: colors.ink }]}>{line.quantity}</Text>
                      {line.returned > 0 ? (
                        <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
                          {line.returned} returned
                        </Text>
                      ) : null}
                    </View>
                    <Text style={[textStyle("data"), { flex: 1.6, color: colors.ink }]}>
                      {formatRupees(line.unitPrice)}
                    </Text>
                    {hasLineDiscount ? (
                      <Text
                        style={[
                          textStyle("data"),
                          { flex: 1.6, color: line.discount > 0 ? colors.warning : colors.inkFaint },
                        ]}
                      >
                        {line.discount > 0 ? `- ${formatRupees(line.discount)}` : "-"}
                      </Text>
                    ) : null}
                  </>
                ) : null}
                <Text
                  style={[
                    textStyle("data"),
                    { flex: wide ? 1.6 : undefined, textAlign: "right", color: colors.ink },
                  ]}
                >
                  {formatRupees(lineNet(line))}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        {/* Returns */}
        {returns.length > 0 ? (
          <Card style={{ gap: spacing[5] }}>
            <CardTitle>Returns</CardTitle>
            {returns.map((ret, index) => (
              <View
                key={ret.id}
                style={{
                  gap: spacing[3],
                  paddingTop: index === 0 ? 0 : spacing[5],
                  borderTopWidth: index === 0 ? 0 : 1,
                  borderTopColor: colors.inkFaint,
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing[4] }}>
                  <Text style={[textStyle("bodyMedium"), { color: colors.ink, flex: 1 }]}>
                    {ret.number} {"·"} {formatDate(ret.date)} {"·"} {ret.reason}
                  </Text>
                  <Text style={[textStyle("title3"), { color: colors.ink }]}>
                    {formatRupees(ret.value)}
                  </Text>
                </View>
                {ret.items.map((entry) => (
                  <View
                    key={entry.lineId}
                    style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing[4] }}
                  >
                    <Text style={[textStyle("body"), { color: colors.ink }]}>{entry.name}</Text>
                    <Text style={[textStyle("data"), { color: colors.ink }]}>- {entry.quantity}</Text>
                  </View>
                ))}
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: spacing[3],
                    padding: spacing[4],
                    borderRadius: radius.md,
                    backgroundColor: colors.surfaceSunken,
                  }}
                >
                  <Badge
                    label={
                      ret.refund.mode === "money"
                        ? "Refunded"
                        : ret.refund.mode === "credit"
                          ? "Store credit"
                          : "No refund"
                    }
                    tone={ret.refund.mode === "none" ? "neutral" : "success"}
                  />
                  <Text style={[textStyle("footnote"), { color: colors.inkMuted, flex: 1 }]}>
                    {ret.refund.mode === "money"
                      ? `${formatRupees(ret.refund.amount)} · ${methodLabel(ret.refund.method ?? "")} · from ${accountLabel(ret.refund.accountId ?? "")}`
                      : ret.refund.mode === "credit"
                        ? `${formatRupees(ret.refund.amount)} kept on ${sale.customerName}'s account`
                        : "Nothing paid back"}
                  </Text>
                </View>
              </View>
            ))}
          </Card>
        ) : null}

        {/* Details, payment and summary */}
        <View style={{ flexDirection: wide ? "row" : "column", gap: spacing[5], alignItems: "stretch" }}>
          <Card style={{ flex: wide ? 1 : undefined, gap: spacing[5] }}>
            <CardTitle>Details</CardTitle>
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing[5], rowGap: spacing[5] }}>
              <Fact label="Customer">{sale.customerName}</Fact>
              <Fact label="Phone">{sale.phone ?? "-"}</Fact>
              <Fact label="Invoice">{sale.number}</Fact>
              <Fact label="Date">{formatDate(sale.date)}</Fact>
            </View>
          </Card>

          <Card style={{ flex: wide ? 1 : undefined, gap: spacing[4] }}>
            <CardTitle>Payment</CardTitle>
            {sale.creditUsed ? (
              <PaymentRow
                title="Store credit"
                detail={`Taken off ${sale.customerName}'s balance`}
                amount={formatRupees(sale.creditUsed)}
                tone="warning"
              />
            ) : null}
            {sale.payments.map((payment, index) => (
              <PaymentRow
                key={index}
                title={methodLabel(payment.method)}
                detail={`Received into ${accountLabel(payment.accountId)}${
                  payment.tendered && payment.tendered > payment.amount
                    ? ` · ${formatRupees(payment.tendered)} handed over, ${formatRupees(payment.tendered - payment.amount)} change`
                    : ""
                }`}
                amount={formatRupees(payment.amount)}
              />
            ))}
            {sale.dueAmount ? (
              <PaymentRow
                title="On account"
                detail={`To be collected from ${sale.customerName}`}
                amount={formatRupees(sale.dueAmount)}
                tone="warning"
              />
            ) : null}
            {paid === 0 && !sale.dueAmount && !sale.creditUsed ? (
              <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
                No payment recorded.
              </Text>
            ) : null}
          </Card>

          <Card style={{ flex: wide ? 1 : undefined, gap: spacing[4] }}>
            <CardTitle>Summary</CardTitle>
            <SummaryLine label="Subtotal" value={formatRupees(sale.subtotal)} />
            {sale.lineDiscounts > 0 ? (
              <SummaryLine label="Item discounts" value={`- ${formatRupees(sale.lineDiscounts)}`} />
            ) : null}
            {sale.billDiscount > 0 ? (
              <SummaryLine label="Bill discount" value={`- ${formatRupees(sale.billDiscount)}`} />
            ) : null}
            {rule}
            <SummaryLine label="Total" value={formatRupees(sale.total)} strong />
            {refunded > 0 ? (
              <>
                <SummaryLine label="Refunded or credited" value={`- ${formatRupees(refunded)}`} />
                <SummaryLine label="Kept" value={formatRupees(sale.total - refunded)} strong />
              </>
            ) : null}
          </Card>
        </View>
      </ScrollView>

      <ReceiptPanel
        open={receiptOpen}
        receipt={receiptFromSale(sale)}
        onClose={() => setReceiptOpen(false)}
      />

      <ReturnPanel
        open={returnOpen}
        sale={sale}
        onClose={() => setReturnOpen(false)}
        onConfirm={confirmReturn}
      />

      <Modal open={voidOpen} onClose={() => setVoidOpen(false)}>
        <View style={{ width: 440, maxWidth: "100%", gap: spacing[3] }}>
          <Text style={[textStyle("title3"), { color: colors.ink }]}>Cancel sale {sale.number}?</Text>
          <Text style={[textStyle("body"), { color: colors.inkMuted }]}>
            It is undone as if it never happened
            {paid > 0
              ? `, ${formatRupees(paid)} is taken back out of the accounts it was paid into`
              : ""}
            {sale.dueAmount || sale.creditUsed
              ? ", and what was put on the customer's account is reversed"
              : ""}
            . The sale stays on record, marked cancelled.
          </Text>
          <Input
            autoFocus
            autoComplete="off"
            accessibilityLabel="Why it is being cancelled"
            placeholder="Why is it being cancelled?"
            value={voidReason}
            onChangeText={setVoidReason}
            style={{ height: 56, fontSize: 18, borderRadius: radius.md }}
          />
          <View
            style={{ flexDirection: "row", justifyContent: "flex-end", gap: spacing[3], marginTop: spacing[3] }}
          >
            <Button label="Keep the sale" variant="secondary" onPress={() => setVoidOpen(false)} />
            <Button
              label="Cancel sale"
              variant="danger"
              disabled={voidReason.trim() === ""}
              onPress={confirmCancel}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}
