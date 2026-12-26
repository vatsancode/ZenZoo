import { useTheme } from "@zenzoo/design-tokens";
import { Card, textStyle } from "@zenzoo/ui-native";
import { useState } from "react";
import { Text, View } from "react-native";
import BigButton from "../../components/BigButton";
import { useScreen } from "../../components/useScreen";
import { isKitchen, isTable, type PairedTill } from "../../services/api/deviceSession";
import { disconnect } from "../pairing/disconnectService";

/** What this tablet is connected as, and the way to connect it as something else. */
export default function TabletSection({ tablet }: { tablet: PairedTill }) {
  const { colors, spacing } = useTheme();
  const { phone } = useScreen();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDisconnect() {
    setBusy(true);
    setError(null);
    const result = await disconnect();
    setBusy(false);
    if (!result.ok) setError(result.error);
  }

  const detail = (label: string, value: string) => (
    <View style={{ gap: spacing[1] }}>
      <Text style={[textStyle("caption"), { color: colors.inkMuted, fontWeight: "700" }]}>
        {label}
      </Text>
      <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>{value}</Text>
    </View>
  );

  return (
    <Card style={{ gap: spacing[6], padding: phone ? spacing[4] : spacing[6] }}>
      <Text style={[textStyle("title3"), { color: colors.ink }]}>This tablet</Text>
      {detail("STORE", tablet.storeName)}
      {detail(
        isKitchen(tablet) ? "KITCHEN SCREEN" : isTable(tablet) ? "TABLE ORDERS TABLET" : "TILL",
        tablet.tillName,
      )}

      {asking ? (
        <View style={{ gap: spacing[4] }}>
          <Text style={[textStyle("body"), { color: colors.ink }]}>
            Disconnect this tablet from {tablet.storeName}? To use it again you need a new code from
            ZenZoo admin. The code decides its store, and whether it is a till, takes table orders
            or is a kitchen screen.
          </Text>
          {error ? (
            <Text
              accessibilityRole="alert"
              style={[textStyle("body"), { color: colors.danger, fontWeight: "600" }]}
            >
              {error}
            </Text>
          ) : null}
          <View style={{ flexDirection: phone ? "column" : "row", gap: spacing[3] }}>
            <View style={phone ? null : { flex: 1 }}>
              <BigButton
                label="Cancel"
                variant="secondary"
                disabled={busy}
                onPress={() => {
                  setAsking(false);
                  setError(null);
                }}
              />
            </View>
            <View style={phone ? null : { flex: 1 }}>
              <BigButton
                label="Disconnect"
                variant="danger"
                loading={busy}
                onPress={() => void handleDisconnect()}
              />
            </View>
          </View>
        </View>
      ) : (
        <BigButton
          label="Disconnect this tablet"
          variant="secondary"
          onPress={() => setAsking(true)}
        />
      )}
    </Card>
  );
}
