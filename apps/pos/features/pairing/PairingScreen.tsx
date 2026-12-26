import { useTheme } from "@zenzoo/design-tokens";
import { Input, textStyle } from "@zenzoo/ui-native";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import BigButton from "../../components/BigButton";
import { useScreen } from "../../components/useScreen";
import { takePairingEndedNotice } from "../../services/api/client";
import { isKitchen, isTable, isTill } from "../../services/api/deviceSession";
import { listUnsent } from "../../services/local-db/outbox";
import { PAIRING_CODE_LENGTH, normalizeCode, pairTill, type PairedTill } from "./pairingService";

export default function PairingScreen() {
  const { colors, spacing, radius } = useTheme();
  const router = useRouter();
  // Side by side (scan | code) on tablets and sideways phones, stacked on upright phones.
  const { sideBySide: wide, short } = useScreen();

  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(() => takePairingEndedNotice());
  const [till, setTill] = useState<PairedTill | null>(null);

  const [unsent, setUnsent] = useState(0);
  const kitchen = till !== null && isKitchen(till);
  const kind = kitchen ? "Kitchen screen" : till && isTable(till) ? "Table orders tablet" : "Till";

  const canSubmit = code.length === PAIRING_CODE_LENGTH && !loading;

  async function handlePair() {
    if (!canSubmit) return;
    setLoading(true);
    setError(null);
    const result = await pairTill(code);
    if (result.ok && !isTill(result.till)) {
      const sales = await listUnsent(null).catch(() => []);
      setUnsent(sales.length);
    }
    setLoading(false);
    if (result.ok) {
      setTill(result.till);
    } else {
      setError(result.error);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surfaceCanvas }}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "center",
        padding: short ? spacing[4] : wide ? spacing[10] : spacing[6],
      }}
    >
      {/* A sideways phone needs the height for the code box and its button. */}
      <Stack.Screen options={{ headerShown: !short }} />
      <View
        style={{
          width: "100%",
          maxWidth: 1100,
          alignSelf: "center",
          gap: short ? spacing[4] : spacing[8],
        }}
      >
        {till ? (
          <View
            style={{
              gap: short ? spacing[4] : spacing[8],
              maxWidth: 640,
              width: "100%",
              alignSelf: "center",
            }}
          >
            <View style={{ gap: spacing[2] }}>
              <Text style={[textStyle("title1"), { color: colors.ink }]}>{kind} paired</Text>
              <Text style={[textStyle("body"), { color: colors.inkMuted }]}>
                This device is now connected to the store below.
              </Text>
            </View>

            <View
              style={{
                gap: spacing[5],
                padding: spacing[6],
                borderRadius: radius.lg,
                backgroundColor: colors.surfaceSunken,
              }}
            >
              <Detail label="STORE" value={till.storeName} />
              <Detail label={kind.toUpperCase()} value={till.tillName} />
            </View>

            {unsent > 0 ? (
              <Text style={[textStyle("body"), { color: colors.danger }]}>
                {unsent === 1 ? "1 sale" : `${unsent} sales`} on this tablet never reached the
                server. They are safe, but only go out once this tablet is paired as a till again.
              </Text>
            ) : null}

            <BigButton
              label={kitchen ? "Open the kitchen screen" : "Continue to sign in"}
              onPress={() => router.replace(kitchen ? "/kitchen" : "/sign-in")}
            />
          </View>
        ) : (
          <>
            <View style={{ gap: spacing[2] }}>
              <Text style={[textStyle("title1"), { color: colors.ink }]}>Pair this tablet</Text>
              <Text style={[textStyle("body"), { color: colors.inkMuted }]}>
                In ZenZoo admin, open Settings, then POS devices, and add a device to get a pairing
                code.
              </Text>
            </View>

            <View style={{ flexDirection: wide ? "row" : "column", gap: spacing[8] }}>
              <View
                style={{
                  flex: wide ? 1 : undefined,
                  minHeight: short ? 160 : wide ? 360 : 200,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: radius.lg,
                  borderWidth: 2,
                  borderStyle: "dashed",
                  borderColor: colors.inkMuted,
                  backgroundColor: colors.surfaceSunken,
                }}
              >
                <Text style={[textStyle("title3"), { color: colors.inkMuted }]}>
                  Camera scan appears here
                </Text>
              </View>

              <OrDivider vertical={wide} />

              <View
                style={{
                  flex: wide ? 1 : undefined,
                  gap: short ? spacing[3] : spacing[5],
                  justifyContent: "center",
                }}
              >
                <Text style={[textStyle("caption"), { color: colors.inkMuted }]}>
                  ENTER THE CODE
                </Text>

                <Input
                  autoCapitalize="characters"
                  autoCorrect={false}
                  placeholder="ABCD1234"
                  value={code}
                  onChangeText={(value) => {
                    setCode(normalizeCode(value));
                    setError(null);
                  }}
                  editable={!loading}
                  invalid={!!error}
                  maxLength={PAIRING_CODE_LENGTH}
                  onSubmitEditing={handlePair}
                  style={{
                    height: short ? 56 : 72,
                    fontSize: 28,
                    letterSpacing: 6,
                    textAlign: "center",
                    borderRadius: radius.lg,
                  }}
                />

                {error ? (
                  <Text
                    style={[textStyle("body"), { color: colors.danger }]}
                    accessibilityRole="alert"
                  >
                    {error}
                  </Text>
                ) : null}

                <BigButton
                  label="Pair tablet"
                  loading={loading}
                  disabled={!canSubmit}
                  onPress={handlePair}
                />
              </View>
            </View>
          </>
        )}
      </View>
    </ScrollView>
  );
}

// A line between the two ways to pair, with "OR" in the middle.
// Vertical on wide screens (columns), horizontal on phones (stacked).
function OrDivider({ vertical }: { vertical: boolean }) {
  const { colors, spacing } = useTheme();
  const line = { backgroundColor: colors.inkFaint, ...(vertical ? { width: 1 } : { height: 1 }) };
  return (
    <View
      style={{
        flexDirection: vertical ? "column" : "row",
        alignItems: "center",
        alignSelf: "stretch",
        gap: spacing[3],
      }}
    >
      <View style={[line, { flex: 1 }]} />
      <Text style={[textStyle("caption"), { color: colors.inkMuted }]}>OR</Text>
      <View style={[line, { flex: 1 }]} />
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ gap: spacing[1] }}>
      <Text style={[textStyle("caption"), { color: colors.inkMuted }]}>{label}</Text>
      <Text style={[textStyle("title3"), { color: colors.ink }]}>{value}</Text>
    </View>
  );
}
