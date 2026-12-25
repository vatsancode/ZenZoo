import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { Stack, usePathname, useRouter, type ErrorBoundaryProps } from "expo-router";
import * as Updates from "expo-updates";
import { useState } from "react";
import { Text, View } from "react-native";
import { getSignedInStaff } from "../services/api/tillSession";
import BigButton from "./BigButton";

/** A failure this soon after Continue means Continue did not help. */
const SOON_MS = 10_000;
let lastContinueAt = 0;

/**
 * Shown in place of a screen that failed, so the cashier is never left with a blank one. Continue
 * goes on selling; if the same thing happens again straight away, restarting the app is offered.
 * Open bills and sales are saved on the tablet as they are made, so neither loses any.
 */
function ErrorScreen({ error, onContinue }: { error: Error; onContinue: () => void }) {
  const { colors, spacing } = useTheme();
  const [again] = useState(() => Date.now() - lastContinueAt < SOON_MS);
  const [restartFailed, setRestartFailed] = useState(false);

  function goOn() {
    lastContinueAt = Date.now();
    onContinue();
  }

  function restart() {
    Updates.reloadAsync().catch((cause) => {
      console.error("[error screen] could not restart the app:", cause);
      setRestartFailed(true);
    });
  }

  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: spacing[6],
        backgroundColor: colors.surfaceCanvas,
      }}
    >
      <View style={{ width: "100%", maxWidth: 480, gap: spacing[6] }}>
        <View style={{ gap: spacing[2] }}>
          <Text
            accessibilityRole="header"
            style={[textStyle("title1"), { color: colors.ink, textAlign: "center" }]}
          >
            {again ? "It happened again" : "Something went wrong"}
          </Text>
          <Text style={[textStyle("body"), { color: colors.inkMuted, textAlign: "center" }]}>
            {restartFailed
              ? "Close the app and open it again. Your open bills and sales are safe."
              : again
                ? "Restart the app and sign in again. Your open bills and sales are safe."
                : "Your open bills and sales are safe. Tap Continue to go on."}
          </Text>
        </View>

        <View style={{ gap: spacing[3] }}>
          {again && !restartFailed ? <BigButton label="Restart app" onPress={restart} /> : null}
          <BigButton label="Continue" variant={again ? "secondary" : "primary"} onPress={goOn} />
        </View>

        {/* Something to read out or photograph when asking for help. */}
        <Text
          numberOfLines={3}
          style={[textStyle("caption"), { color: colors.inkMuted, textAlign: "center" }]}
        >
          {String(error?.message ?? error)}
        </Text>
      </View>
    </View>
  );
}

/**
 * For one screen: every route in app/ exports it as `ErrorBoundary`. The rest of the app keeps
 * running, so a signed-in cashier goes back to billing without a PIN.
 */
export function ScreenError({ error, retry }: ErrorBoundaryProps) {
  const router = useRouter();
  const pathname = usePathname();

  function onContinue() {
    if (pathname !== "/billing" && getSignedInStaff()) router.dismissTo("/billing");
    else void retry();
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ErrorScreen error={error} onContinue={onContinue} />
    </>
  );
}

/** For everything around the screens. There is nowhere to go back to here, only trying again. */
export function AppError({ error, retry }: ErrorBoundaryProps) {
  return <ErrorScreen error={error} onContinue={() => void retry()} />;
}
