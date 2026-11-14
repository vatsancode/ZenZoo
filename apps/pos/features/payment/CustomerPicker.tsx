import { useTheme } from "@zenzoo/design-tokens";
import { Input, textStyle } from "@zenzoo/ui-native";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { formatRupees } from "../billing/money";
import { MOCK_CUSTOMERS, WALK_IN_ID, WALK_IN_NAME, type PosCustomer } from "./customers";

interface CustomerPickerProps {
  customer: PosCustomer | undefined;
  onPick: (customerId: string) => void;
}

/** Walk-in customer by default; "Change" opens a searchable list of the store's customers. */
export default function CustomerPicker({ customer, onPick }: CustomerPickerProps) {
  const { colors, spacing, radius } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const needle = query.trim().toLowerCase();
  const matches = MOCK_CUSTOMERS.filter(
    (c) => needle === "" || c.name.toLowerCase().includes(needle) || c.phone.replace(/\s/g, "").includes(needle.replace(/\s/g, "")),
  );

  function pick(id: string) {
    onPick(id);
    setOpen(false);
    setQuery("");
  }

  return (
    <View style={{ gap: spacing[3] }}>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[3],
          padding: spacing[4],
          borderRadius: radius.md,
          backgroundColor: colors.surfaceSunken,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View style={{ flex: 1 }}>
          <Text style={[textStyle("title3"), { color: colors.ink }]}>
            {customer?.name ?? WALK_IN_NAME}
          </Text>
          {customer ? (
            <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>{customer.phone}</Text>
          ) : null}
          {customer && customer.owes > 0 ? (
            <Text style={[textStyle("callout"), { color: colors.warning }]}>
              Already owes {formatRupees(customer.owes)} on account
            </Text>
          ) : null}
        </View>
        <Text style={[textStyle("callout"), { color: colors.accent, fontWeight: "700" }]}>
          {open ? "Close" : "Change"}
        </Text>
      </Pressable>

      {open ? (
        <View style={{ gap: spacing[2] }}>
          <Input
            placeholder="Search name or phone"
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            style={{ height: 56, fontSize: 18, borderRadius: radius.md }}
          />
          {/* A long customer list scrolls inside its own box instead of growing the popup. */}
          <ScrollView
            style={{ maxHeight: 220 }}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing[2] }}
          >
          {[
            { id: WALK_IN_ID, name: WALK_IN_NAME, phone: "" },
            ...matches.map(({ id, name, phone }) => ({ id, name, phone })),
          ].map((row) => (
            <Pressable
              key={row.id}
              onPress={() => pick(row.id)}
              accessibilityRole="button"
              style={({ pressed }) => ({
                paddingVertical: spacing[3],
                paddingHorizontal: spacing[4],
                borderRadius: radius.md,
                backgroundColor: colors.surfaceSunken,
                borderWidth: 2,
                borderColor:
                  (customer?.id ?? WALK_IN_ID) === row.id ? colors.accent : "transparent",
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>
                {row.name}
              </Text>
              {row.phone ? (
                <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>{row.phone}</Text>
              ) : null}
            </Pressable>
          ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
