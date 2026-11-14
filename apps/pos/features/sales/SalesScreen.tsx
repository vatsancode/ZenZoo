import { useTheme } from "@zenzoo/design-tokens";
import { Button, Input, textStyle } from "@zenzoo/ui-native";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import Badge from "../../components/Badge";
import MenuIcon from "../../components/MenuIcon";
import SideMenu from "../../components/SideMenu";
import StatTile, { StatRow } from "../../components/StatTile";
import { formatRupees } from "../billing/money";
import SalesFilterPanel, { NO_FILTERS, type SalesFilters } from "./SalesFilterPanel";
import {
  accountLabel,
  formatDate,
  methodLabel,
  SALE_STATUS_LABEL,
  saleDiscountTotal,
  saleMethods,
  salePaymentLabel,
  saleRefundTotal,
  saleStatus,
  saleUnits,
  type Sale,
} from "./salesData";
import { useSalesList } from "./salesStore";
import { statusTone } from "./statusTone";

const WIDE_BREAKPOINT = 900;
const PAGE_SIZES = [10, 25, 50];

/** Every sale made at this till: totals up top, then a searchable, filterable list. Same flow as the admin's Sales. */
export default function SalesScreen() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;
  const router = useRouter();
  const sales = useSalesList();

  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<SalesFilters>(NO_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sales.filter((sale) => {
      // A sale that spent any store credit counts under "Store credit", even if money paid the rest.
      if (filters.methods.length > 0 && !saleMethods(sale).some((m) => filters.methods.includes(m)))
        return false;
      if (
        filters.accounts.length > 0 &&
        !sale.payments.some((payment) => filters.accounts.includes(payment.accountId))
      )
        return false;
      if (filters.from !== "" && sale.date < filters.from) return false;
      if (filters.to !== "" && sale.date > filters.to) return false;
      if (!q) return true;
      return (
        sale.number.toLowerCase().includes(q) ||
        sale.customerName.toLowerCase().includes(q) ||
        sale.lines.some((line) => line.name.toLowerCase().includes(q))
      );
    });
  }, [sales, query, filters]);

  // The figures follow the filter. A cancelled sale never happened: listed, but counts for nothing.
  const counted = filtered.filter((sale) => !sale.voided);
  const refunds = counted.reduce((sum, sale) => sum + saleRefundTotal(sale), 0);
  const revenue = counted.reduce((sum, sale) => sum + sale.total, 0) - refunds;
  const discounts = counted.reduce((sum, sale) => sum + saleDiscountTotal(sale), 0);
  const units = counted.reduce((sum, sale) => sum + saleUnits(sale), 0);

  const rangeLabel =
    filters.from && filters.to
      ? filters.from === filters.to
        ? formatDate(filters.from)
        : `${formatDate(filters.from)} - ${formatDate(filters.to)}`
      : filters.from
        ? `From ${formatDate(filters.from)}`
        : filters.to
          ? `Until ${formatDate(filters.to)}`
          : "";
  // One removable pill per filter, however many values it holds.
  const pills = [
    ...(rangeLabel
      ? [{ key: "range", text: `Date: ${rangeLabel}`, clear: { from: "", to: "" } }]
      : []),
    ...(filters.methods.length > 0
      ? [
          {
            key: "methods",
            text: `Payment: ${filters.methods.map(methodLabel).join(", ")}`,
            clear: { methods: [] },
          },
        ]
      : []),
    ...(filters.accounts.length > 0
      ? [
          {
            key: "accounts",
            text: `Received into: ${filters.accounts.map((id) => accountLabel(id)).join(", ")}`,
            clear: { accounts: [] },
          },
        ]
      : []),
  ];

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const open = (sale: Sale) => router.push(`/sales/${encodeURIComponent(sale.id)}`);

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceCanvas }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: wide ? spacing[8] : spacing[4], gap: spacing[5] }}
      >
        {/* Header: hamburger and title */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[4] }}>
          <Pressable
            onPress={() => setMenuOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            style={({ pressed }) => ({
              width: 56,
              height: 56,
              borderRadius: radius.md,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.surfaceSunken,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <MenuIcon color={colors.ink} />
          </Pressable>
          <Text style={[textStyle("title1"), { color: colors.ink }]}>Sales</Text>
        </View>

        {/* Search and filters */}
        <View style={{ gap: spacing[3] }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: spacing[3],
            }}
          >
            <View style={{ flex: 1, maxWidth: wide ? 380 : undefined }}>
              <Input
                placeholder="Search invoice, customer, item..."
                accessibilityLabel="Search sales"
                value={query}
                onChangeText={(text) => {
                  setQuery(text);
                  setPage(1);
                }}
                autoCorrect={false}
                style={{ height: 56, fontSize: 18, borderRadius: radius.md }}
              />
            </View>
            <Button
              label={`Filters${pills.length > 0 ? ` · ${pills.length}` : ""}`}
              variant="secondary"
              onPress={() => setFiltersOpen(true)}
            />
          </View>

          {pills.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing[2] }}>
              {pills.map((pill) => (
                <Pressable
                  key={pill.key}
                  onPress={() => {
                    setFilters({ ...filters, ...pill.clear });
                    setPage(1);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove filter ${pill.text}`}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing[2],
                    minHeight: 40,
                    paddingHorizontal: spacing[4],
                    borderRadius: radius.full,
                    backgroundColor: colors.surfaceSunken,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Text style={[textStyle("callout"), { color: colors.ink }]} numberOfLines={1}>
                    {pill.text}
                  </Text>
                  <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>{"✕"}</Text>
                </Pressable>
              ))}
              <Pressable
                onPress={() => {
                  setFilters(NO_FILTERS);
                  setPage(1);
                }}
                accessibilityRole="button"
                style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: spacing[2] }}
              >
                <Text style={[textStyle("callout"), { color: colors.accent, fontWeight: "700" }]}>
                  Clear all
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <StatRow>
          <StatTile
            label="Sales"
            value={String(filtered.length)}
            hint={`${units} ${units === 1 ? "unit" : "units"} sold`}
          />
          <StatTile
            label="Revenue"
            value={formatRupees(revenue)}
            hint={refunds > 0 ? `After ${formatRupees(refunds)} refunded` : "Taken after discounts"}
          />
          <StatTile
            label="Discounts given"
            value={formatRupees(discounts)}
            hint="On items and bills"
          />
        </StatRow>

        {filtered.length === 0 ? (
          <Text style={[textStyle("callout"), { color: colors.inkMuted, padding: spacing[6] }]}>
            {sales.length === 0
              ? "No sales yet. Sales made in Billing appear here."
              : "No sales match your search."}
          </Text>
        ) : (
          <>
            {wide ? (
              <SalesTable rows={visible} onOpen={open} />
            ) : (
              <View style={{ gap: spacing[3] }}>
                {visible.map((sale) => (
                  <SaleCard key={sale.id} sale={sale} onOpen={open} />
                ))}
              </View>
            )}

            {/* Pagination */}
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: spacing[3],
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[2] }}>
                <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>Rows</Text>
                {PAGE_SIZES.map((size) => {
                  const active = size === pageSize;
                  return (
                    <Pressable
                      key={size}
                      onPress={() => {
                        setPageSize(size);
                        setPage(1);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={{
                        minWidth: 48,
                        height: 44,
                        borderRadius: radius.md,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: active ? colors.accent : colors.surfaceSunken,
                      }}
                    >
                      <Text
                        style={[
                          textStyle("callout"),
                          { color: active ? colors.onAccent : colors.ink, fontWeight: "600" },
                        ]}
                      >
                        {size}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[3] }}>
                <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
                  {(currentPage - 1) * pageSize + 1}&ndash;
                  {Math.min(currentPage * pageSize, filtered.length)} of {filtered.length}
                </Text>
                <PagerButton
                  label={"‹"}
                  description="Previous page"
                  disabled={currentPage <= 1}
                  onPress={() => setPage(currentPage - 1)}
                />
                <PagerButton
                  label={"›"}
                  description="Next page"
                  disabled={currentPage >= pageCount}
                  onPress={() => setPage(currentPage + 1)}
                />
              </View>
            </View>
          </>
        )}
      </ScrollView>

      <SalesFilterPanel
        open={filtersOpen}
        filters={filters}
        onClose={() => setFiltersOpen(false)}
        onApply={(next) => {
          setFilters(next);
          setPage(1);
          setFiltersOpen(false);
        }}
      />

      <SideMenu open={menuOpen} onClose={() => setMenuOpen(false)} current="sales" />
    </View>
  );
}

function paymentSubline(sale: Sale): string {
  const accounts =
    sale.payments.length === 0
      ? "No money taken"
      : Array.from(new Set(sale.payments.map((payment) => accountLabel(payment.accountId)))).join(", ");
  return `${accounts}${sale.creditUsed ? ` · ${formatRupees(sale.creditUsed)} credit` : ""}${
    sale.dueAmount ? ` · ${formatRupees(sale.dueAmount)} due` : ""
  }`;
}

function itemsLabel(sale: Sale): string {
  const count = saleUnits(sale);
  return `${count} ${count === 1 ? "item" : "items"}`;
}

/** The admin's sales table: Invoice, Date, Customer, Items, Payment, Status, Discount, Total. */
function SalesTable({ rows, onOpen }: { rows: Sale[]; onOpen: (sale: Sale) => void }) {
  const { colors, spacing, radius } = useTheme();
  // flex weights per column
  const W = { number: 1.5, date: 1.5, customer: 2.2, items: 1, payment: 3, status: 1.8, discount: 1.4, total: 1.4 };
  const header = (label: string, flex: number, align: "left" | "right" = "left") => (
    <Text
      style={[
        textStyle("caption"),
        { flex, color: colors.inkMuted, textAlign: align, fontWeight: "700" },
      ]}
    >
      {label}
    </Text>
  );

  return (
    <View
      style={{
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.inkFaint,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing[3],
          paddingHorizontal: spacing[4],
          paddingVertical: spacing[3],
          backgroundColor: colors.surfaceSunken,
        }}
      >
        {header("INVOICE", W.number)}
        {header("DATE", W.date)}
        {header("CUSTOMER", W.customer)}
        {header("ITEMS", W.items)}
        {header("PAYMENT", W.payment)}
        {header("STATUS", W.status)}
        {header("DISCOUNT", W.discount, "right")}
        {header("TOTAL", W.total, "right")}
      </View>

      {rows.map((sale) => {
        const status = saleStatus(sale);
        const off = saleDiscountTotal(sale);
        return (
          <Pressable
            key={sale.id}
            onPress={() => onOpen(sale)}
            accessibilityRole="button"
            accessibilityLabel={`Open sale ${sale.number}`}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: spacing[3],
              minHeight: 72,
              paddingHorizontal: spacing[4],
              borderTopWidth: 1,
              borderTopColor: colors.inkFaint,
              backgroundColor: pressed ? colors.surfaceSunken : "transparent",
            })}
          >
            <Text style={[textStyle("dataSmall"), { flex: W.number, color: colors.inkMuted }]}>
              {sale.number}
            </Text>
            <Text style={[textStyle("body"), { flex: W.date, color: colors.ink }]}>
              {formatDate(sale.date)}
            </Text>
            <Text
              style={[
                textStyle("body"),
                { flex: W.customer, color: sale.customerId ? colors.ink : colors.inkMuted },
              ]}
              numberOfLines={1}
            >
              {sale.customerName}
            </Text>
            <Text style={[textStyle("body"), { flex: W.items, color: colors.ink }]}>
              {itemsLabel(sale)}
            </Text>
            <View style={{ flex: W.payment }}>
              <Text style={[textStyle("body"), { color: colors.ink }]}>{salePaymentLabel(sale)}</Text>
              <Text style={[textStyle("footnote"), { color: colors.inkMuted }]} numberOfLines={1}>
                {paymentSubline(sale)}
              </Text>
            </View>
            <View style={{ flex: W.status }}>
              <Badge label={SALE_STATUS_LABEL[status]} tone={statusTone(status)} />
            </View>
            <Text
              style={[
                textStyle("data"),
                { flex: W.discount, textAlign: "right", color: off > 0 ? colors.warning : colors.inkMuted },
              ]}
            >
              {off > 0 ? `- ${formatRupees(off)}` : "-"}
            </Text>
            <Text style={[textStyle("data"), { flex: W.total, textAlign: "right", color: colors.ink }]}>
              {formatRupees(sale.total)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A sale as a card, on a narrow screen. */
function SaleCard({ sale, onOpen }: { sale: Sale; onOpen: (sale: Sale) => void }) {
  const { colors, spacing, radius } = useTheme();
  const status = saleStatus(sale);
  return (
    <Pressable
      onPress={() => onOpen(sale)}
      accessibilityRole="button"
      accessibilityLabel={`Open sale ${sale.number}`}
      style={({ pressed }) => ({
        gap: spacing[2],
        padding: spacing[4],
        borderRadius: radius.md,
        backgroundColor: colors.surfaceSunken,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing[3] }}>
        <Text style={[textStyle("dataSmall"), { color: colors.inkMuted }]}>{sale.number}</Text>
        <Badge label={SALE_STATUS_LABEL[status]} tone={statusTone(status)} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing[3] }}>
        <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "700", flex: 1 }]} numberOfLines={1}>
          {sale.customerName}
        </Text>
        <Text style={[textStyle("data"), { color: colors.ink }]}>{formatRupees(sale.total)}</Text>
      </View>
      <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
        {formatDate(sale.date)} {"·"} {itemsLabel(sale)} {"·"} {salePaymentLabel(sale)}
      </Text>
    </Pressable>
  );
}

function PagerButton({
  label,
  description,
  disabled,
  onPress,
}: {
  label: string;
  description: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={description}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surfaceSunken,
        opacity: disabled ? 0.35 : pressed ? 0.7 : 1,
      })}
    >
      <Text style={[textStyle("title2"), { color: colors.ink }]}>{label}</Text>
    </Pressable>
  );
}
