import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { Text, View } from "react-native";
import Toggle from "../../components/Toggle";
import { useScreen } from "../../components/useScreen";
import { formatRupees } from "../billing/money";
import { KIND_LABEL, type CatalogueItem } from "./catalogueData";

interface CatalogueTableProps {
  rows: CatalogueItem[];
  wide: boolean;
  /** The Type column only tells rows apart on the "All" tab. */
  showType: boolean;
  categoryLabelOf: (categoryId: string) => string;
  /** Switch an item on or off. */
  onToggle: (item: CatalogueItem, enabled: boolean) => void;
}

function Badge({ label }: { label: string }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      style={{
        alignSelf: "flex-start",
        paddingHorizontal: spacing[3],
        paddingVertical: spacing[1],
        borderRadius: radius.full,
        backgroundColor: colors.surfaceSunken,
      }}
    >
      <Text style={[textStyle("caption"), { color: colors.inkMuted, fontWeight: "600" }]}>
        {label}
      </Text>
    </View>
  );
}

function priceCell(item: CatalogueItem) {
  if (item.pricing === "custom") return <Badge label="Custom per order" />;
  return null;
}

function priceText(item: CatalogueItem): string {
  if (item.price === undefined) return "No price";
  return item.variantCount > 1 ? `from ${formatRupees(item.price)}` : formatRupees(item.price);
}

/** The admin's catalogue table: Name, Type, Category, Pricing and row actions. */
export default function CatalogueTable({
  rows,
  wide,
  showType,
  categoryLabelOf,
  onToggle,
}: CatalogueTableProps) {
  const { colors, spacing, radius } = useTheme();
  const { width, phone } = useScreen();

  // Cards: one to a line on an upright phone, two where there is room.
  if (!wide) {
    const room = width - spacing[4] * 2;
    const cardWidth = phone ? room : Math.floor((room - spacing[3]) / 2);
    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing[3] }}>
        {rows.map((item) => (
          <View
            key={item.id}
            style={{
              width: cardWidth,
              gap: spacing[2],
              padding: spacing[4],
              borderRadius: radius.md,
              backgroundColor: colors.surfaceSunken,
              opacity: item.enabled ? 1 : 0.6,
            }}
          >
            <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "700" }]}>
              {item.name}
            </Text>
            <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
              {categoryLabelOf(item.categoryId)} {"·"} {KIND_LABEL[item.kind]}
            </Text>
            {priceCell(item) ?? (
              <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>
                {priceText(item)}
              </Text>
            )}
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
                {item.enabled ? "On" : "Off · disabled"}
              </Text>
              <Toggle
                value={item.enabled}
                onChange={(next) => onToggle(item, next)}
                accessibilityLabel={`${item.name} available`}
              />
            </View>
          </View>
        ))}
      </View>
    );
  }

  // flex weights per column
  const W = { name: 3, type: 2, category: 2.5, pricing: 2, available: 1.3 };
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
        {header("NAME", W.name)}
        {showType ? header("TYPE", W.type) : null}
        {header("CATEGORY", W.category)}
        {header("PRICING", W.pricing)}
        {header("AVAILABLE", W.available)}
      </View>

      {rows.map((item) => (
        <View
          key={item.id}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing[3],
            minHeight: 64,
            paddingHorizontal: spacing[4],
            borderTopWidth: 1,
            borderTopColor: colors.inkFaint,
            opacity: item.enabled ? 1 : 0.6,
          }}
        >
          <View style={{ flex: W.name, flexDirection: "row", alignItems: "center", gap: spacing[2] }}>
            <Text style={[textStyle("body"), { color: colors.ink, flexShrink: 1 }]} numberOfLines={1}>
              {item.name}
            </Text>
            {item.enabled ? null : <Badge label="Disabled" />}
          </View>
          {showType ? (
            <View style={{ flex: W.type }}>
              <Badge label={KIND_LABEL[item.kind]} />
            </View>
          ) : null}
          <Text
            style={[textStyle("body"), { flex: W.category, color: colors.ink }]}
            numberOfLines={1}
          >
            {categoryLabelOf(item.categoryId)}
          </Text>
          <View style={{ flex: W.pricing }}>
            {priceCell(item) ?? (
              <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>
                {priceText(item)}
              </Text>
            )}
          </View>
          <View style={{ flex: W.available }}>
            <Toggle
              value={item.enabled}
              onChange={(next) => onToggle(item, next)}
              accessibilityLabel={`${item.name} available`}
            />
          </View>
        </View>
      ))}
    </View>
  );
}
