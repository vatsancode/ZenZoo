import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { useState } from "react";
import { Text, View } from "react-native";
import SelectField from "../../components/SelectField";
import { useScreen } from "../../components/useScreen";
import { formatRupees } from "../billing/money";
import { WALK_IN_ID, WALK_IN_NAME, type PosCustomer } from "./customers";
import { useCustomerSearch } from "./useCustomers";

interface CustomerPickerProps {
  customer: PosCustomer | undefined;
  /** Nothing means a walk-in customer. */
  onPick: (customer?: PosCustomer) => void;
}

/**
 * Walk-in customer by default. A dropdown with a search box over the business's customers; the
 * chosen one's phone and balance show under it.
 */
export default function CustomerPicker({ customer, onPick }: CustomerPickerProps) {
  const { colors, spacing } = useTheme();
  const { short } = useScreen();
  const [query, setQuery] = useState("");
  const { matches, more, loading } = useCustomerSearch(query);
  const note = loading
    ? "Loading customers. They need the internet the first time."
    : matches.length === 0 && query.trim() !== ""
      ? "No customer matches."
      : more
        ? "Type a name or phone to see more."
        : null;

  return (
    <View style={{ gap: spacing[2] }}>
      <SelectField
        accessibilityLabel="Customer"
        height={short ? 48 : 56}
        searchPlaceholder="Search name or phone"
        value={customer?.id ?? WALK_IN_ID}
        chosenLabel={customer?.name ?? WALK_IN_NAME}
        options={[
          { value: WALK_IN_ID, label: WALK_IN_NAME, pinned: true },
          ...matches.map((match) => ({
            value: match.id,
            label: match.name,
            detail: match.phone ?? undefined,
          })),
        ]}
        onSearch={setQuery}
        onChange={(id) => onPick(matches.find((match) => match.id === id))}
        note={note}
      />
      {customer?.phone ? (
        <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>{customer.phone}</Text>
      ) : null}
      {customer && customer.owes > 0 ? (
        <Text style={[textStyle("callout"), { color: colors.warning }]}>
          Already owes {formatRupees(customer.owes)} on account
        </Text>
      ) : null}
      {customer && customer.credit > 0 ? (
        <Text style={[textStyle("callout"), { color: colors.success }]}>
          Has {formatRupees(customer.credit)} store credit
        </Text>
      ) : null}
    </View>
  );
}
