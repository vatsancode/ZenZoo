import { useTheme } from "@zenzoo/design-tokens";
import { Button, Input, textStyle } from "@zenzoo/ui-native";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Badge from "../../components/Badge";
import MenuIcon from "../../components/MenuIcon";
import SideMenu from "../../components/SideMenu";
import StatTile, { StatRow } from "../../components/StatTile";
import { useScreen } from "../../components/useScreen";
import type { HistoryRow } from "../../services/local-db/salesHistory";
import { formatRupees } from "../billing/money";
import { WALK_IN_NAME } from "../payment/customers";
import { datePresets, formatDate, formatDateTime } from "./dates";
import SalesFilterPanel, { NO_FILTERS, todayFilters, type SalesFilters } from "./SalesFilterPanel";
import { UPLOAD_LABEL, uploadTone } from "./uploadState";
import { useSalesHistory } from "./useSalesHistory";

const PAGE_SIZES = [10, 25, 50];

const UPLOAD_PILL: Record<Exclude<SalesFilters["upload"], "all">, string> = {
  waiting: "Waiting",
  needs_review: "Needs attention",
  uploaded: "Uploaded",
};

/**
 * The sales this tablet made, from its own saved copies: totals up top, then a searchable,
 * filterable list showing whether each has reached the server. Opens on today.
 */
export default function SalesScreen() {
  const { colors, spacing, radius } = useTheme();
  const { wide, short } = useScreen();
  const router = useRouter();

  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<SalesFilters>(todayFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const applied = useMemo(() => ({ ...filters, search: query }), [filters, query]);
  const { rows, totals, loading } = useSalesHistory(applied, page, pageSize);

  const preset = datePresets().find((item) => item.from === filters.from && item.to === filters.to);
  const rangeLabel = preset
    ? preset.label
    : filters.from && filters.to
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
      ? [{ key: "methods", text: `Payment: ${filters.methods.join(", ")}`, clear: { methods: [] } }]
      : []),
    ...(filters.upload !== "all"
      ? [
          {
            key: "upload",
            text: `Upload: ${UPLOAD_PILL[filters.upload]}`,
            clear: { upload: "all" as const },
          },
        ]
      : []),
  ];

  const pageCount = Math.max(1, Math.ceil(totals.count / pageSize));
  const currentPage = Math.min(page, pageCount);

  const open = (sale: HistoryRow) => router.push(`/sales/${encodeURIComponent(sale.id)}`);

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceCanvas }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: wide && !short ? spacing[8] : spacing[4],
          gap: short ? spacing[3] : spacing[5],
        }}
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
          <View style={{ flex: 1 }}>
            <Text style={[textStyle("title1"), { color: colors.ink }]}>Sales</Text>
            <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
              Sales made on this till. Every till&apos;s sales are in admin.
            </Text>
          </View>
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
                placeholder="Search receipt, customer, item..."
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
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                gap: spacing[2],
              }}
            >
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
            value={String(totals.count)}
            hint={`${totals.units} ${totals.units === 1 ? "unit" : "units"} sold`}
          />
          <StatTile label="Total" value={formatRupees(totals.total)} hint="Taken after discounts" />
          <StatTile
            label="Cash received"
            value={formatRupees(totals.cash)}
            hint="Should be in the drawer from these sales"
          />
          <StatTile
            label="Discounts given"
            value={formatRupees(totals.discount)}
            hint="On items and bills"
          />
        </StatRow>

        {loading ? null : totals.count === 0 ? (
          <Text style={[textStyle("callout"), { color: colors.inkMuted, padding: spacing[6] }]}>
            {query.trim() || pills.some((pill) => pill.key !== "range")
              ? "No sales match your search."
              : rangeLabel
                ? rangeLabel === "Today"
                  ? "No sales yet today. Sales made in Billing appear here."
                  : "No sales in this period."
                : "No sales yet. Sales made in Billing appear here."}
          </Text>
        ) : (
          <>
            {wide ? (
              <SalesTable rows={rows} onOpen={open} />
            ) : (
              <View style={{ gap: spacing[3] }}>
                {rows.map((sale) => (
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
                  {Math.min(currentPage * pageSize, totals.count)} of {totals.count}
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

function itemsLabel(sale: HistoryRow): string {
  if (sale.units === null) return "-";
  return `${sale.units} ${sale.units === 1 ? "item" : "items"}`;
}

function paymentLabel(sale: HistoryRow): string {
  if (sale.units === null) return "This sale can't be shown";
  return sale.methods.length === 0 ? "No money taken" : sale.methods.join(" + ");
}

/** Receipt number, and under it the number the server saved it as when that differs. */
function ReceiptNumber({ sale }: { sale: HistoryRow }) {
  const { colors } = useTheme();
  return (
    <View>
      <Text style={[textStyle("dataSmall"), { color: colors.inkMuted }]}>{sale.receiptNumber}</Text>
      {sale.serverNumber ? (
        <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
          Saved as {sale.serverNumber}
        </Text>
      ) : null}
    </View>
  );
}

/** The sales as a table: Receipt, Time, Customer, Items, Payment, Upload, Discount, Total. */
function SalesTable({ rows, onOpen }: { rows: HistoryRow[]; onOpen: (sale: HistoryRow) => void }) {
  const { colors, spacing, radius } = useTheme();
  // flex weights per column
  const W = {
    number: 1.6,
    date: 2,
    customer: 2,
    items: 1,
    payment: 2.2,
    upload: 1.8,
    discount: 1.3,
    total: 1.4,
  };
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
        {header("RECEIPT", W.number)}
        {header("TIME", W.date)}
        {header("CUSTOMER", W.customer)}
        {header("ITEMS", W.items)}
        {header("PAYMENT", W.payment)}
        {header("UPLOAD", W.upload)}
        {header("DISCOUNT", W.discount, "right")}
        {header("TOTAL", W.total, "right")}
      </View>

      {rows.map((sale) => (
        <Pressable
          key={sale.id}
          onPress={() => onOpen(sale)}
          accessibilityRole="button"
          accessibilityLabel={`Open sale ${sale.receiptNumber}`}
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
          <View style={{ flex: W.number }}>
            <ReceiptNumber sale={sale} />
          </View>
          <Text style={[textStyle("body"), { flex: W.date, color: colors.ink }]}>
            {formatDateTime(sale.soldAt)}
          </Text>
          <Text
            style={[
              textStyle("body"),
              { flex: W.customer, color: sale.customerName ? colors.ink : colors.inkMuted },
            ]}
            numberOfLines={1}
          >
            {sale.customerName ?? WALK_IN_NAME}
          </Text>
          <Text style={[textStyle("body"), { flex: W.items, color: colors.ink }]}>
            {itemsLabel(sale)}
          </Text>
          <Text
            style={[textStyle("body"), { flex: W.payment, color: colors.ink }]}
            numberOfLines={2}
          >
            {paymentLabel(sale)}
          </Text>
          <View style={{ flex: W.upload }}>
            <Badge label={UPLOAD_LABEL[sale.status]} tone={uploadTone(sale.status)} />
          </View>
          <Text
            style={[
              textStyle("data"),
              {
                flex: W.discount,
                textAlign: "right",
                color: sale.discount > 0 ? colors.warning : colors.inkMuted,
              },
            ]}
          >
            {sale.discount > 0 ? `- ${formatRupees(sale.discount)}` : "-"}
          </Text>
          <Text
            style={[textStyle("data"), { flex: W.total, textAlign: "right", color: colors.ink }]}
          >
            {formatRupees(sale.total)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A sale as a card, on a narrow screen. */
function SaleCard({ sale, onOpen }: { sale: HistoryRow; onOpen: (sale: HistoryRow) => void }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Pressable
      onPress={() => onOpen(sale)}
      accessibilityRole="button"
      accessibilityLabel={`Open sale ${sale.receiptNumber}`}
      style={({ pressed }) => ({
        gap: spacing[2],
        padding: spacing[4],
        borderRadius: radius.md,
        backgroundColor: colors.surfaceSunken,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[3],
        }}
      >
        <ReceiptNumber sale={sale} />
        <Badge label={UPLOAD_LABEL[sale.status]} tone={uploadTone(sale.status)} />
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[3],
        }}
      >
        <Text
          style={[textStyle("body"), { color: colors.ink, fontWeight: "700", flex: 1 }]}
          numberOfLines={1}
        >
          {sale.customerName ?? WALK_IN_NAME}
        </Text>
        <Text style={[textStyle("data"), { color: colors.ink }]}>{formatRupees(sale.total)}</Text>
      </View>
      <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
        {formatDateTime(sale.soldAt)} {"·"} {itemsLabel(sale)} {"·"} {paymentLabel(sale)}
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
