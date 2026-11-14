import { useTheme } from "@zenzoo/design-tokens";
import { Button, textStyle } from "@zenzoo/ui-native";
import { Text, View } from "react-native";
import SidePanel from "../../components/SidePanel";
import type { ReceiptData } from "./receipt";
import ReceiptPreview from "./ReceiptPreview";
import { usePrint } from "./usePrint";

interface ReceiptPanelProps {
  open: boolean;
  receipt: ReceiptData;
  onClose: () => void;
}

/** A receipt in a side panel with a Print button: for reprinting an earlier sale. */
export default function ReceiptPanel({ open, receipt, onClose }: ReceiptPanelProps) {
  const { colors, spacing } = useTheme();
  const { print, printing, linesFor, columns, areaColumns, settings } = usePrint();

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      title={`Receipt · ${receipt.number}`}
      width={520}
      footer={
        <View style={{ flexDirection: "row", gap: spacing[3] }}>
          <View style={{ flex: 1 }}>
            <Button label="Close" variant="secondary" onPress={onClose} />
          </View>
          <View style={{ flex: 2 }}>
            <Button label="Print copy" loading={printing} onPress={() => void print(receipt)} />
          </View>
        </View>
      }
    >
      <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
        {settings.configured
          ? "A copy marked DUPLICATE prints on your printer."
          : "No printer is set up on this till yet. Add one in Settings, from the menu."}
      </Text>
      <ReceiptPreview lines={linesFor(receipt)} columns={columns} areaColumns={areaColumns} />
    </SidePanel>
  );
}
