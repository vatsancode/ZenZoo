import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useScreen } from "../../components/useScreen";
import PinPad from "./PinPad";
import { PIN_LENGTH, signInWithPin } from "./staffService";

/** Sign in with a PIN alone - the PIN says who is billing. The server counts the wrong tries. */
export default function StaffSignInScreen() {
  const { colors, spacing } = useTheme();
  const { short } = useScreen();
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Seconds left on a lock the server put on this till after too many wrong PINs.
  const [lockedFor, setLockedFor] = useState(0);

  const locked = lockedFor > 0;

  useEffect(() => {
    if (!locked) return;
    const timer = setInterval(() => {
      setLockedFor((seconds) => {
        // When the lock runs out, clear its message too so no stale "wait" text is left behind.
        if (seconds <= 1) setError(null);
        return Math.max(0, seconds - 1);
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [locked]);

  async function handleChange(next: string) {
    setPin(next);
    setError(null);
    if (next.length < PIN_LENGTH) return;

    setChecking(true);
    const result = await signInWithPin(next);
    setChecking(false);

    if (result.ok) {
      router.replace("/billing");
      return;
    }
    setPin("");
    if (result.lockedSeconds) {
      // The countdown message below says it; keeping the server's text as well would linger.
      setLockedFor(result.lockedSeconds);
      return;
    }
    setError(result.error);
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surfaceCanvas }}
      contentContainerStyle={{
        flexGrow: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing[6],
        paddingVertical: short ? spacing[4] : spacing[6],
      }}
    >
      {/* A sideways phone needs the whole height for the keys. */}
      <Stack.Screen options={{ headerShown: !short }} />
      <PinPad
        length={PIN_LENGTH}
        value={pin}
        invalid={!!error}
        disabled={checking || locked}
        onChange={handleChange}
        heading={
          <View style={{ gap: spacing[1], alignItems: "center" }}>
            <Text style={[textStyle("title1"), { color: colors.ink }]}>Sign in</Text>
            <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
              Enter your {PIN_LENGTH}-digit PIN.
            </Text>
          </View>
        }
        message={
          locked ? (
            <Text
              style={[textStyle("callout"), { color: colors.danger, textAlign: "center" }]}
              accessibilityRole="alert"
            >
              Too many wrong tries. Try again in {lockedFor}{" "}
              {lockedFor === 1 ? "second" : "seconds"}.
            </Text>
          ) : error ? (
            <Text
              style={[textStyle("callout"), { color: colors.danger, textAlign: "center" }]}
              accessibilityRole="alert"
            >
              {error}
            </Text>
          ) : null
        }
      />
    </ScrollView>
  );
}
