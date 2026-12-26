import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { Text, View } from "react-native";
import BigButton from "../../components/BigButton";
import CheckBox from "../../components/CheckBox";
import SidePanel from "../../components/SidePanel";
import type { Category } from "../../services/kitchen/boardRules";
import { hideCategories } from "../../services/kitchen/kitchenBoard";

interface FilterPanelProps {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  hidden: string[];
}

/** Which menu categories this kitchen cooks. Kept on this tablet; other tablets aren't affected. */
export default function FilterPanel({ open, onClose, categories, hidden }: FilterPanelProps) {
  const { colors, spacing } = useTheme();
  return (
    <SidePanel
      open={open}
      onClose={onClose}
      title="Dishes on this screen"
      width={440}
      footer={<BigButton label="Done" onPress={onClose} />}
    >
      <Text style={[textStyle("body"), { color: colors.inkMuted }]}>
        Untick what another kitchen makes. This changes only this tablet.
      </Text>
      {categories.length === 0 ? (
        <Text style={[textStyle("body"), { color: colors.ink }]}>
          This store&apos;s menu has no categories yet.
        </Text>
      ) : null}
      <View style={{ gap: spacing[2] }}>
        {categories.map((category) => (
          <CheckBox
            key={category.id}
            checked={!hidden.includes(category.id)}
            onChange={(show) =>
              hideCategories(
                show ? hidden.filter((id) => id !== category.id) : [...hidden, category.id],
              )
            }
          >
            <Text style={[textStyle("title3"), { flex: 1, color: colors.ink }]}>
              {category.name}
            </Text>
          </CheckBox>
        ))}
      </View>
    </SidePanel>
  );
}
