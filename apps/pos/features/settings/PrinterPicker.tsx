import { useTheme } from "@zenzoo/design-tokens";
import { Button, Input, Modal, textStyle } from "@zenzoo/ui-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import Chips from "../../components/Chips";
import { useScreen } from "../../components/useScreen";
import {
  CONNECTION_LABEL,
  DEFAULT_PORT,
  printer,
  type Connection,
  type PrinterDevice,
} from "../../services/printer";
import { updatePrinterSettings, usePrinterSettings } from "../printer/printerStore";

const CONNECTIONS: Connection[] = ["wifi", "bluetooth", "usb"];

const CONNECTION_HELP: Record<Connection, string> = {
  wifi: "On the shop's Wi-Fi, or plugged into the router. Tip: give the printer a fixed IP in the router.",
  bluetooth: "No cable. Pair the printer in the tablet's Bluetooth settings first (PIN is often 0000 or 1234).",
  usb: "Plugged into this tablet with a cable.",
};

const decimal = /^\d*$/;

interface PrinterPickerProps {
  open: boolean;
  onClose: () => void;
}

/** A popup that looks for printers by itself and lets the person tap the one they use. */
export default function PrinterPicker({ open, onClose }: PrinterPickerProps) {
  const { colors, spacing, radius } = useTheme();
  const { phone, short } = useScreen();
  const settings = usePrinterSettings();

  const [connection, setConnection] = useState<Connection>(settings.connection);
  const [devices, setDevices] = useState<PrinterDevice[] | null>(null);
  const [scanning, setScanning] = useState(false);
  const [searchCount, setSearchCount] = useState(0);
  const [scanError, setScanError] = useState<string | null>(null);
  const [picked, setPicked] = useState<PrinterDevice | null>(null);
  const [manual, setManual] = useState(false);
  const [host, setHost] = useState("");
  const [port, setPort] = useState(DEFAULT_PORT);

  // Each time the popup opens, start from what is set now.
  useEffect(() => {
    if (!open) return;
    setConnection(settings.connection);
    setPicked(null);
    setManual(false);
    setHost(settings.host);
    setPort(settings.port || DEFAULT_PORT);
    setSearchCount(0);
  }, [open]);

  // Search as soon as the popup opens, and again whenever the connection changes.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setScanning(true);
    setDevices(null);
    setScanError(null);
    printer
      .scan(connection)
      .then((found) => {
        if (cancelled) return;
        setDevices(found);
        setScanning(false);
      })
      .catch((error) => {
        console.warn("[printer] search failed:", error);
        if (cancelled) return;
        setScanError(error instanceof Error ? error.message : "Couldn't look for printers.");
        setDevices([]);
        setScanning(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, connection, searchCount]);

  const isWifi = connection === "wifi";
  const canUse = manual ? host.trim() !== "" : picked !== null;

  function use() {
    if (manual) {
      updatePrinterSettings({
        connection: "wifi",
        host: host.trim(),
        port: port || DEFAULT_PORT,
        deviceId: "",
        deviceName: `Printer at ${host.trim()}`,
      });
    } else if (picked) {
      updatePrinterSettings(
        isWifi
          ? {
              connection,
              deviceId: picked.id,
              deviceName: picked.name,
              host: picked.address ?? "",
              port: DEFAULT_PORT,
            }
          : { connection, deviceId: picked.id, deviceName: picked.name },
      );
    }
    onClose();
  }

  const caption = (text: string) => (
    <Text style={[textStyle("caption"), { color: colors.inkMuted, fontWeight: "700" }]}>{text}</Text>
  );
  const small = (text: string) => (
    <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>{text}</Text>
  );
  const link = (label: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{ minHeight: 44, justifyContent: "center" }}
    >
      <Text style={[textStyle("callout"), { color: colors.accent, fontWeight: "700" }]}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal open={open} onClose={onClose}>
      <View
        style={{ width: 480, maxWidth: "100%", flexShrink: 1, gap: short ? spacing[3] : spacing[5] }}
      >
        <Text style={[textStyle("title3"), { color: colors.ink }]}>Choose your printer</Text>

        {/* Scrolls when the screen is short or many printers are found; the buttons stay put. */}
        <ScrollView
          style={{ flexGrow: 0, flexShrink: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: spacing[5] }}
        >
        <View style={{ gap: spacing[3] }}>
          {caption("CONNECTED BY")}
          <Chips
            accessibilityLabel="How the printer is connected"
            options={CONNECTIONS.map((code) => ({ value: code, label: CONNECTION_LABEL[code] }))}
            value={[connection]}
            onChange={(next) => {
              const chosen = (next[0] as Connection | undefined) ?? connection;
              if (chosen === connection) return;
              setConnection(chosen);
              setPicked(null);
              setManual(false);
            }}
          />
          {small(CONNECTION_HELP[connection])}
        </View>

        {manual ? (
          <View style={{ gap: spacing[3] }}>
            {caption("PRINTER ADDRESS")}
            <View style={{ flexDirection: "row", gap: spacing[3] }}>
              <View style={{ flex: 3 }}>
                <Input
                  placeholder="192.168.1.50"
                  accessibilityLabel="Printer address"
                  keyboardType="numbers-and-punctuation"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={host}
                  onChangeText={setHost}
                  style={{ height: 56, fontSize: 18, borderRadius: radius.md }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Input
                  placeholder={String(DEFAULT_PORT)}
                  accessibilityLabel="Printer port"
                  keyboardType="number-pad"
                  value={String(port || "")}
                  onChangeText={(text) => {
                    if (decimal.test(text)) setPort(Number(text));
                  }}
                  style={{ height: 56, fontSize: 18, borderRadius: radius.md }}
                />
              </View>
            </View>
            {small("Print the printer's own test slip to see its address. The second box is almost always 9100.")}
            {link("Back to the list", () => setManual(false))}
          </View>
        ) : (
          <View style={{ gap: spacing[3] }}>
            {scanning ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[3], minHeight: 44 }}>
                <ActivityIndicator color={colors.inkMuted} />
                <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
                  Looking for printers...
                </Text>
              </View>
            ) : devices !== null && devices.length === 0 ? (
              <View style={{ gap: spacing[2] }}>
                <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>
                  We couldn&apos;t find a printer
                </Text>
                {small(scanError ?? "Check that the printer is switched on, has paper, and is close by.")}
                {isWifi ? small("It also needs to be on the same Wi-Fi as this tablet, not the guest Wi-Fi.") : null}
              </View>
            ) : (
              <>
                {small(`Found ${devices?.length ?? 0} ${devices?.length === 1 ? "printer" : "printers"}`)}
                {devices?.map((device) => {
                  const chosen = picked
                    ? picked.id === device.id
                    : settings.connection === connection && settings.deviceId === device.id;
                  return (
                    <Pressable
                      key={device.id}
                      onPress={() => setPicked(device)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: chosen }}
                      style={({ pressed }) => ({
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: spacing[3],
                        minHeight: 64,
                        paddingHorizontal: spacing[5],
                        borderRadius: radius.md,
                        borderWidth: 2,
                        borderColor: chosen ? colors.accent : "transparent",
                        backgroundColor: colors.surfaceSunken,
                        opacity: pressed ? 0.7 : 1,
                      })}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>
                          {device.name}
                        </Text>
                        {device.address ? (
                          <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
                            {device.address}
                          </Text>
                        ) : null}
                      </View>
                      {chosen ? (
                        <Text style={[textStyle("callout"), { color: colors.accent, fontWeight: "700" }]}>
                          Selected
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </>
            )}

            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: spacing[3] }}>
              {link("Search again", () => setSearchCount((count) => count + 1))}
              {isWifi ? link("Don't see it? Enter its address", () => setManual(true)) : null}
            </View>
          </View>
        )}

        </ScrollView>

        <View style={{ flexDirection: "row", gap: spacing[3] }}>
          <View style={phone ? { flexGrow: 1 } : { flex: 1 }}>
            <Button label="Cancel" variant="secondary" onPress={onClose} />
          </View>
          <View style={phone ? { flexGrow: 2 } : { flex: 2 }}>
            <Button label="Use this printer" disabled={!canUse} onPress={use} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
