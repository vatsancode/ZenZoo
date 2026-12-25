import { useTheme } from "@zenzoo/design-tokens";
import { Button, Card, textStyle } from "@zenzoo/ui-native";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Badge from "../../components/Badge";
import StatTile, { StatRow } from "../../components/StatTile";
import { useScreen } from "../../components/useScreen";
import { formatRupees } from "../billing/money";
import { WALK_IN_NAME } from "../payment/customers";
import { receiptFromRecord } from "../receipt/buildReceipt";
import ReceiptPanel from "../receipt/ReceiptPanel";
import { formatDateTime } from "./dates";
import type { SaleRecord } from "./saleRecord";
import { flagText, UPLOAD_LABEL, uploadTone } from "./uploadState";
import { useHistorySale } from "./useSalesHistory";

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

function CardTitle({ children }: { children: string }) {
  const { colors } = useTheme();
  return <Text style={[textStyle("headline"), { color: colors.ink }]}>{children}</Text>;
}

/** A saved copy that has what this screen shows. Anything else is treated as unreadable. */
function readable(value: unknown): value is SaleRecord {
  const sale = value as SaleRecord | null;
  return (
    !!sale &&
    typeof sale === "object" &&
    Array.isArray(sale.lines) &&
    Array.isArray(sale.payments) &&
    typeof sale.total === "number" &&
    typeof sale.soldAt === "string"
  );
}

/** One sale made on this till, from its saved copy: what was sold, how it was paid, and where it is. */
export default function SaleDetailScreen({ saleId }: { saleId: string }) {
  const { colors, spacing, radius } = useTheme();
  const { wide, phone, short } = useScreen();
  const router = useRouter();
  const found = useHistorySale(saleId);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const backButton = (
    <Pressable
      // Closes this sale, so looking through many doesn't leave them all open behind the list.
      onPress={() => router.dismissTo("/sales")}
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

  const notice = (text: string, tone: "plain" | "warning" = "plain") => (
    <View
      style={{
        padding: spacing[4],
        borderRadius: radius.md,
        backgroundColor: colors.surfaceSunken,
      }}
    >
      <Text
        style={[textStyle("callout"), { color: tone === "warning" ? colors.warning : colors.ink }]}
      >
        {text}
      </Text>
    </View>
  );

  if (found === undefined) {
    return <View style={{ flex: 1, backgroundColor: colors.surfaceCanvas }} />;
  }

  if (found === null || !readable(found.sale)) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.surfaceCanvas,
          padding: spacing[4],
          gap: spacing[5],
        }}
      >
        <View style={{ flexDirection: "row" }}>{backButton}</View>
        <Text style={[textStyle("title1"), { color: colors.ink }]}>
          {found ? `Sale ${found.receiptNumber}` : "Sale not found"}
        </Text>
        <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
          {found
            ? "This sale's saved copy can't be read, so it can't be shown or reprinted."
            : "This sale isn't on this till."}
        </Text>
      </View>
    );
  }

  const sale = found.sale;
  const customerName = sale.customer?.name ?? WALK_IN_NAME;
  const units = sale.lines.reduce((sum, line) => sum + line.quantity, 0);
  const discount = sale.subtotal - sale.total;
  const methods = sale.payments.map((payment) => payment.name);
  const savedAs =
    found.serverNumber && found.serverNumber !== found.receiptNumber ? found.serverNumber : null;

  const rule = (
    <View style={{ height: 1, backgroundColor: colors.inkFaint, alignSelf: "stretch" }} />
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceCanvas }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: wide && !short ? spacing[8] : spacing[4],
          gap: short ? spacing[3] : spacing[5],
        }}
      >
        {/* Header: back, title and the one action */}
        <View
          style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing[4] }}
        >
          {backButton}
          {/* On an upright phone the title gets a line to itself. */}
          <View style={{ flex: 1, minWidth: phone ? "100%" : 220, gap: spacing[1] }}>
            <Text style={[textStyle("title1"), { color: colors.ink }]}>
              Sale {sale.receiptNumber}
            </Text>
            <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
              {formatDateTime(sale.soldAt)} {"·"} {customerName}
            </Text>
          </View>
          <Badge label={UPLOAD_LABEL[found.status]} tone={uploadTone(found.status)} />
          <Button
            label="Reprint receipt"
            variant="secondary"
            onPress={() => setReceiptOpen(true)}
          />
        </View>

        {notice(
          "Returns and cancellations are done in admin for now. If this sale was returned or cancelled there, it still shows here as it was made.",
        )}

        <StatRow>
          <StatTile
            label="Total"
            value={formatRupees(sale.total)}
            hint={`${units} ${units === 1 ? "unit" : "units"}`}
          />
          <StatTile
            label="Discount given"
            value={formatRupees(discount)}
            hint={discount > 0 ? "On the bill" : "No discount"}
          />
          <StatTile
            label="Paid by"
            value={methods.length === 0 ? "-" : methods.join(" + ")}
            hint={sale.change > 0 ? `${formatRupees(sale.change)} change given` : "No change given"}
          />
        </StatRow>

        {/* Upload */}
        <Card style={{ gap: spacing[3] }}>
          <CardTitle>Upload</CardTitle>
          <Text style={[textStyle("body"), { color: colors.ink }]}>
            {found.status === "uploaded"
              ? savedAs
                ? `The server has this sale, saved as ${savedAs}.`
                : "The server has this sale."
              : found.status === "waiting"
                ? "Waiting to reach the server. It goes by itself when the till is online."
                : (found.problem ?? "This sale needs attention.")}
          </Text>
          {found.serverFlags.map((flag) => (
            <Text key={flag} style={[textStyle("callout"), { color: colors.warning }]}>
              {flag === "duplicate_number" && savedAs
                ? `${flagText(flag)} This one was saved as ${savedAs}.`
                : flagText(flag)}
            </Text>
          ))}
        </Card>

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
                {(
                  [
                    ["ITEM", 4, "left"],
                    ["QTY", 1.2, "left"],
                    ["PRICE", 1.6, "left"],
                    ["TOTAL", 1.6, "right"],
                  ] as const
                ).map(([label, flex, align]) => (
                  <Text
                    key={label}
                    style={[
                      textStyle("caption"),
                      { flex, color: colors.inkMuted, fontWeight: "700", textAlign: align },
                    ]}
                  >
                    {label}
                  </Text>
                ))}
              </View>
            ) : null}
            {sale.lines.map((line, index) => (
              <View
                key={`${line.variantId}-${index}`}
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
                  {line.note ? (
                    <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
                      {line.note}
                    </Text>
                  ) : null}
                  {!wide ? (
                    <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
                      {line.quantity} × {formatRupees(line.unitPrice)}
                    </Text>
                  ) : null}
                </View>
                {wide ? (
                  <>
                    <Text style={[textStyle("data"), { flex: 1.2, color: colors.ink }]}>
                      {line.quantity}
                    </Text>
                    <Text style={[textStyle("data"), { flex: 1.6, color: colors.ink }]}>
                      {formatRupees(line.unitPrice)}
                    </Text>
                  </>
                ) : null}
                <Text
                  style={[
                    textStyle("data"),
                    { flex: wide ? 1.6 : undefined, textAlign: "right", color: colors.ink },
                  ]}
                >
                  {formatRupees(line.gross)}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        {/* Details, payment and summary */}
        <View
          style={{ flexDirection: wide ? "row" : "column", gap: spacing[5], alignItems: "stretch" }}
        >
          <Card style={{ flex: wide ? 1 : undefined, gap: spacing[5] }}>
            <CardTitle>Details</CardTitle>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                columnGap: spacing[5],
                rowGap: spacing[5],
              }}
            >
              <Fact label="Customer">{customerName}</Fact>
              <Fact label="Cashier">{sale.cashier.name}</Fact>
              <Fact label="Receipt">{sale.receiptNumber}</Fact>
              <Fact label="Time">{formatDateTime(sale.soldAt)}</Fact>
            </View>
          </Card>

          <Card style={{ flex: wide ? 1 : undefined, gap: spacing[4] }}>
            <CardTitle>Payment</CardTitle>
            {sale.payments.length === 0 ? (
              <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
                No money taken: the bill came to nothing.
              </Text>
            ) : null}
            {sale.payments.map((payment, index) => (
              <View
                key={index}
                style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing[4] }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[textStyle("body"), { color: colors.ink }]}>{payment.name}</Text>
                  {payment.tendered !== undefined && payment.tendered > payment.amount ? (
                    <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
                      {formatRupees(payment.tendered)} handed over,{" "}
                      {formatRupees(payment.tendered - payment.amount)} change
                    </Text>
                  ) : null}
                </View>
                <Text style={[textStyle("data"), { color: colors.ink }]}>
                  {formatRupees(payment.amount)}
                </Text>
              </View>
            ))}
          </Card>

          <Card style={{ flex: wide ? 1 : undefined, gap: spacing[4] }}>
            <CardTitle>Summary</CardTitle>
            <SummaryLine label="Subtotal" value={formatRupees(sale.subtotal)} />
            {discount > 0 ? (
              <SummaryLine label="Bill discount" value={`- ${formatRupees(discount)}`} />
            ) : null}
            {rule}
            <SummaryLine label="Total" value={formatRupees(sale.total)} strong />
          </Card>
        </View>
      </ScrollView>

      <ReceiptPanel
        open={receiptOpen}
        receipt={receiptFromRecord(sale, { duplicate: true })}
        onClose={() => setReceiptOpen(false)}
      />
    </View>
  );
}
