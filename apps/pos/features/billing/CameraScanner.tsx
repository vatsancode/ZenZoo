import { useTheme } from "@zenzoo/design-tokens";
import { Button, Modal, textStyle } from "@zenzoo/ui-native";
import { CameraView, useCameraPermissions, type CameraViewProps } from "expo-camera";
import type { ComponentType } from "react";
import { Text, View } from "react-native";
import { useScreen } from "../../components/useScreen";
import ScanCatcher from "./ScanCatcher";

// expo-camera's class type is built against another copy of the React types (same mismatch as
// ThemeProvider's TS2786), so it is used through a plain component type.
const Camera = CameraView as unknown as ComponentType<CameraViewProps>;

interface CameraScannerProps {
  open: boolean;
  onClose: () => void;
  /** Called for every code the camera reads; the popup stays open for the next item. */
  onCode: (code: string) => void;
  /** Called for every code from a USB or Bluetooth scanner. */
  onScannerCode: (code: string) => void;
}

const BARCODE_TYPES = ["ean13", "ean8", "upc_a", "upc_e", "code128", "code39", "code93", "itf14", "qr"] as const;

/** Scanning with the tablet's camera or a connected scanner. Stays open for several items. */
export default function CameraScanner({ open, onClose, onCode, onScannerCode }: CameraScannerProps) {
  const { colors, spacing, radius } = useTheme();
  const { short } = useScreen();
  const [permission, requestPermission] = useCameraPermissions();

  return (
    <Modal open={open} onClose={onClose}>
      <View style={{ width: 520, maxWidth: "100%", flexShrink: 1, gap: short ? spacing[3] : spacing[5] }}>
        {open ? <ScanCatcher onScan={onScannerCode} /> : null}
        <Text style={[textStyle("title3"), { color: colors.ink }]}>Scan items</Text>
        {!permission ? null : permission.granted ? (
          <View style={{ height: 300, flexShrink: 1, borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.surfaceSunken }}>
            {open ? (
              <Camera
                style={{ flex: 1 }}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
                onBarcodeScanned={(result: { data: string }) => onCode(result.data)}
              />
            ) : null}
          </View>
        ) : (
          <View style={{ gap: spacing[3] }}>
            <Text style={[textStyle("body"), { color: colors.ink }]}>
              ZenZoo POS needs the camera to read barcodes.
            </Text>
            {permission.canAskAgain ? (
              <View style={{ flexDirection: "row" }}>
                <Button label="Allow camera" onPress={() => requestPermission()} />
              </View>
            ) : (
              <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
                Allow it in the tablet&apos;s Settings, under Apps, ZenZoo POS, Permissions.
              </Text>
            )}
          </View>
        )}
        <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
          Hold the barcode inside the frame, or use a connected scanner. Each item is added as it is
          read.
        </Text>
        <Button label="Done" variant="secondary" onPress={onClose} />
      </View>
    </Modal>
  );
}
